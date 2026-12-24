# GENERATED FILE — DO NOT EDIT BY HAND.
# Regenerate with:   npm --prefix backend run sdk:generate
# Verify in CI with: npm --prefix backend run sdk:check
# 
# Derived from backend/docs/windels-platform.openapi.yaml (itself derived
# from the Express router tree). One method per REST operation, named from
# its operationId. Operations whose OpenAPI shapes are untyped
# (x-schema-derived: false) accept/return untyped values.

from typing import Any

from ._runtime import WmpcClient

class WmpcOperations:
    """One method per WMPC REST operation (derived from the OpenAPI document)."""

    def __init__(self, client: WmpcClient) -> None:
        self._client = client

    def abTest_get_(self) -> object:
        """GET /api/v1/ab-tests · operationId: abTest_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ab-tests")

    def abTest_post_(self, body: object) -> object:
        """POST /api/v1/ab-tests · operationId: abTest_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ab-tests", body=body)

    def abTest_get_id(self, id: str) -> object:
        """GET /api/v1/ab-tests/{id} · operationId: abTest_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ab-tests/{id}", path_params={"id": id})

    def abTest_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/ab-tests/{id} · operationId: abTest_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ab-tests/{id}", path_params={"id": id}, body=body)

    def abTest_delete_id(self, id: str) -> object:
        """DELETE /api/v1/ab-tests/{id} · operationId: abTest_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ab-tests/{id}", path_params={"id": id})

    def accessibilityCompliance_get_(self) -> object:
        """GET /api/v1/accessibility-compliance · operationId: accessibilityCompliance_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/accessibility-compliance")

    def accessibilityCompliance_post_(self, body: object) -> object:
        """POST /api/v1/accessibility-compliance · operationId: accessibilityCompliance_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/accessibility-compliance", body=body)

    def accessibilityCompliance_get_id(self, id: str) -> object:
        """GET /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/accessibility-compliance/{id}", path_params={"id": id})

    def accessibilityCompliance_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/accessibility-compliance/{id}", path_params={"id": id}, body=body)

    def accessibilityCompliance_delete_id(self, id: str) -> object:
        """DELETE /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/accessibility-compliance/{id}", path_params={"id": id})

    def accessibilityFramework_listAudits(self) -> object:
        """GET /api/v1/accessibility/audits · operationId: accessibilityFramework_listAudits · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/accessibility/audits")

    def accessibilityFramework_createAudit(self, body: object) -> object:
        """POST /api/v1/accessibility/audits · operationId: accessibilityFramework_createAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/accessibility/audits", body=body)

    def accountSecurity_myIdentity(self) -> object:
        """GET /api/v1/account-security/me · operationId: accountSecurity_myIdentity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/account-security/me")

    def accountSecurity_myDestinationChanges(self) -> object:
        """GET /api/v1/account-security/payout-destinations · operationId: accountSecurity_myDestinationChanges · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/account-security/payout-destinations")

    def accountSecurity_myDestinationChange(self, changeUid: str) -> object:
        """GET /api/v1/account-security/payout-destinations/{changeUid} · operationId: accountSecurity_myDestinationChange · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/account-security/payout-destinations/{changeUid}", path_params={"changeUid": changeUid})

    def accountSecurity_verifyDestinationIdentity(self, changeUid: str, body: object) -> object:
        """POST /api/v1/account-security/payout-destinations/{changeUid}/verify-identity · operationId: accountSecurity_verifyDestinationIdentity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/payout-destinations/{changeUid}/verify-identity", path_params={"changeUid": changeUid}, body=body)

    def accountSecurity_verifyDestinationOwnership(self, changeUid: str, body: object) -> object:
        """POST /api/v1/account-security/payout-destinations/{changeUid}/verify-ownership · operationId: accountSecurity_verifyDestinationOwnership · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/payout-destinations/{changeUid}/verify-ownership", path_params={"changeUid": changeUid}, body=body)

    def accountSecurity_myPinStatus(self) -> object:
        """GET /api/v1/account-security/pin · operationId: accountSecurity_myPinStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/account-security/pin")

    def accountSecurity_revealMyPin(self, body: object) -> object:
        """POST /api/v1/account-security/pin/reveal · operationId: accountSecurity_revealMyPin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/pin/reveal", body=body)

    def accountSecurity_verifyMyPin(self, body: object) -> object:
        """POST /api/v1/account-security/pin/verify · operationId: accountSecurity_verifyMyPin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/pin/verify", body=body)

    def accountSecurity_myPreviousPayoutAccount(self) -> object:
        """GET /api/v1/account-security/previous-payout-account · operationId: accountSecurity_myPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/account-security/previous-payout-account")

    def accountSecurity_verifyMyPreviousPayoutAccount(self, body: object) -> object:
        """POST /api/v1/account-security/previous-payout-account/verify · operationId: accountSecurity_verifyMyPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/previous-payout-account/verify", body=body)

    def accountSecurity_mySecurityStatus(self) -> object:
        """GET /api/v1/account-security/status · operationId: accountSecurity_mySecurityStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/account-security/status")

    def accountSecurity_issueStepUp(self, body: object) -> object:
        """POST /api/v1/account-security/step-up · operationId: accountSecurity_issueStepUp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/step-up", body=body)

    def accountSecurity_changeMyUsername(self, body: object) -> object:
        """POST /api/v1/account-security/username · operationId: accountSecurity_changeMyUsername · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/account-security/username", body=body)

    def adminProduct_list(self) -> object:
        """GET /api/v1/admin-products · operationId: adminProduct_list · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products")

    def adminProduct_detail(self, id: str) -> object:
        """GET /api/v1/admin-products/{id} · operationId: adminProduct_detail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products/{id}", path_params={"id": id})

    def adminProduct_saveProduct(self, id: str, body: object) -> object:
        """PUT /api/v1/admin-products/{id} · operationId: adminProduct_saveProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin-products/{id}", path_params={"id": id}, body=body)

    def adminProduct_moderate(self, id: str, body: object) -> object:
        """POST /api/v1/admin-products/{id}/moderate · operationId: adminProduct_moderate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin-products/{id}/moderate", path_params={"id": id}, body=body)

    def adminProduct_replaceDemoVendor(self, id: str, body: object) -> object:
        """POST /api/v1/admin-products/{id}/replace-demo-vendor · operationId: adminProduct_replaceDemoVendor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin-products/{id}/replace-demo-vendor", path_params={"id": id}, body=body)

    def adminProduct_listAttributes(self, categoryId: str) -> object:
        """GET /api/v1/admin-products/categories/{categoryId}/attributes · operationId: adminProduct_listAttributes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products/categories/{categoryId}/attributes", path_params={"categoryId": categoryId})

    def adminProduct_upsertAttribute(self, body: object) -> object:
        """POST /api/v1/admin-products/categories/attributes · operationId: adminProduct_upsertAttribute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin-products/categories/attributes", body=body)

    def adminProduct_deleteAttribute(self, id: str) -> object:
        """DELETE /api/v1/admin-products/categories/attributes/{id} · operationId: adminProduct_deleteAttribute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/admin-products/categories/attributes/{id}", path_params={"id": id})

    def adminProduct_getLimits(self) -> object:
        """GET /api/v1/admin-products/limits · operationId: adminProduct_getLimits · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products/limits")

    def adminProduct_updateLimits(self, body: object) -> object:
        """PUT /api/v1/admin-products/limits · operationId: adminProduct_updateLimits · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin-products/limits", body=body)

    def adminProduct_listPromotions(self) -> object:
        """GET /api/v1/admin-products/promotions · operationId: adminProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products/promotions")

    def adminProduct_decidePromotion(self, requestId: str, body: object) -> object:
        """POST /api/v1/admin-products/promotions/{requestId}/decide · operationId: adminProduct_decidePromotion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin-products/promotions/{requestId}/decide", path_params={"requestId": requestId}, body=body)

    def adminProduct_stats(self) -> object:
        """GET /api/v1/admin-products/stats · operationId: adminProduct_stats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products/stats")

    def adminProduct_vendorHistory(self, vendorId: str) -> object:
        """GET /api/v1/admin-products/vendors/{vendorId}/history · operationId: adminProduct_vendorHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin-products/vendors/{vendorId}/history", path_params={"vendorId": vendorId})

    def admin_listAdmins(self) -> object:
        """GET /api/v1/admin/accounts · operationId: admin_listAdmins · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/accounts")

    def admin_createAdmin(self, body: object) -> object:
        """POST /api/v1/admin/accounts · operationId: admin_createAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/accounts", body=body)

    def admin_getApiUsage(self) -> object:
        """GET /api/v1/admin/api-usage · operationId: admin_getApiUsage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/api-usage")

    def auctionAdmin_adminListAuctions(self) -> object:
        """GET /api/v1/admin/auctions · operationId: auctionAdmin_adminListAuctions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/auctions")

    def auctionAdmin_adminCancelAuction(self, id: str, body: object) -> object:
        """POST /api/v1/admin/auctions/{id}/cancel · operationId: auctionAdmin_adminCancelAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/auctions/{id}/cancel", path_params={"id": id}, body=body)

    def auctionAdmin_adminFlagDispute(self, id: str, body: object) -> object:
        """POST /api/v1/admin/auctions/{id}/dispute · operationId: auctionAdmin_adminFlagDispute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/auctions/{id}/dispute", path_params={"id": id}, body=body)

    def auctionAdmin_adminResolveDispute(self, id: str, body: object) -> object:
        """POST /api/v1/admin/auctions/{id}/resolve · operationId: auctionAdmin_adminResolveDispute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/auctions/{id}/resolve", path_params={"id": id}, body=body)

    def auctionAdmin_adminGetConfig(self) -> object:
        """GET /api/v1/admin/auctions/config · operationId: auctionAdmin_adminGetConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/auctions/config")

    def auctionAdmin_adminUpdateConfig(self, body: object) -> object:
        """PATCH /api/v1/admin/auctions/config · operationId: auctionAdmin_adminUpdateConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/auctions/config", body=body)

    def auctionAdmin_adminRunLifecycle(self, body: object) -> object:
        """POST /api/v1/admin/auctions/lifecycle/run · operationId: auctionAdmin_adminRunLifecycle · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/auctions/lifecycle/run", body=body)

    def admin_getAuditLog(self) -> object:
        """GET /api/v1/admin/audit-log · operationId: admin_getAuditLog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/audit-log")

    def admin_exportAuditLogCsv(self) -> object:
        """GET /api/v1/admin/audit-log/export.csv · operationId: admin_exportAuditLogCsv · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/audit-log/export.csv")

    def admin_getAutoDeleteSetting(self) -> object:
        """GET /api/v1/admin/auto-delete · operationId: admin_getAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/auto-delete")

    def admin_setAutoDeleteSetting(self, body: object) -> object:
        """PUT /api/v1/admin/auto-delete · operationId: admin_setAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/auto-delete", body=body)

    def automotiveAdmin_get_config(self) -> object:
        """GET /api/v1/admin/automotive/config · operationId: automotiveAdmin_get_config · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/automotive/config")

    def automotiveAdmin_patch_config(self, body: object) -> object:
        """PATCH /api/v1/admin/automotive/config · operationId: automotiveAdmin_patch_config · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/automotive/config", body=body)

    def automotiveAdmin_post_documents_id_review(self, id: str, body: object) -> object:
        """POST /api/v1/admin/automotive/documents/{id}/review · operationId: automotiveAdmin_post_documents_id_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/automotive/documents/{id}/review", path_params={"id": id}, body=body)

    def automotiveAdmin_get_orders(self) -> object:
        """GET /api/v1/admin/automotive/orders · operationId: automotiveAdmin_get_orders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/automotive/orders")

    def automotiveAdmin_post_orders_id_resolve(self, id: str, body: object) -> object:
        """POST /api/v1/admin/automotive/orders/{id}/resolve · operationId: automotiveAdmin_post_orders_id_resolve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/automotive/orders/{id}/resolve", path_params={"id": id}, body=body)

    def automotiveAdmin_get_overview(self) -> object:
        """GET /api/v1/admin/automotive/overview · operationId: automotiveAdmin_get_overview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/automotive/overview")

    def automotiveAdmin_post_reports_id_resolve(self, id: str, body: object) -> object:
        """POST /api/v1/admin/automotive/reports/{id}/resolve · operationId: automotiveAdmin_post_reports_id_resolve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/automotive/reports/{id}/resolve", path_params={"id": id}, body=body)

    def automotiveAdmin_post_reviews_id_moderate(self, id: str, body: object) -> object:
        """POST /api/v1/admin/automotive/reviews/{id}/moderate · operationId: automotiveAdmin_post_reviews_id_moderate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/automotive/reviews/{id}/moderate", path_params={"id": id}, body=body)

    def automotiveAdmin_post_sellers_id_review(self, id: str, body: object) -> object:
        """POST /api/v1/admin/automotive/sellers/{id}/review · operationId: automotiveAdmin_post_sellers_id_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/automotive/sellers/{id}/review", path_params={"id": id}, body=body)

    def automotiveAdmin_post_vehicles_id_moderate(self, id: str, body: object) -> object:
        """POST /api/v1/admin/automotive/vehicles/{id}/moderate · operationId: automotiveAdmin_post_vehicles_id_moderate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/automotive/vehicles/{id}/moderate", path_params={"id": id}, body=body)

    def adminDelivery_auditTrail(self) -> object:
        """GET /api/v1/admin/delivery/audit · operationId: adminDelivery_auditTrail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/audit")

    def adminDelivery_listBilling(self) -> object:
        """GET /api/v1/admin/delivery/billing · operationId: adminDelivery_listBilling · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/billing")

    def adminDelivery_reconcileBilling(self, billingId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/billing/{billingId}/reconcile · operationId: adminDelivery_reconcileBilling · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/billing/{billingId}/reconcile", path_params={"billingId": billingId}, body=body)

    def adminDelivery_recordInvoice(self, body: object) -> object:
        """POST /api/v1/admin/delivery/billing/invoices · operationId: adminDelivery_recordInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/billing/invoices", body=body)

    def adminDelivery_dashboard(self) -> object:
        """GET /api/v1/admin/delivery/dashboard · operationId: adminDelivery_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/dashboard")

    def adminDelivery_listShipments_2(self) -> object:
        """GET /api/v1/admin/delivery/exceptions · operationId: adminDelivery_listShipments_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/exceptions")

    def adminDelivery_resolveException(self, exceptionId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/exceptions/{exceptionId}/resolve · operationId: adminDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/exceptions/{exceptionId}/resolve", path_params={"exceptionId": exceptionId}, body=body)

    def adminDelivery_listPickupLocations(self) -> object:
        """GET /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_listPickupLocations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/pickup-locations")

    def adminDelivery_createPickupLocation(self, body: object) -> object:
        """POST /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_createPickupLocation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/pickup-locations", body=body)

    def adminDelivery_suspendPickupLocation(self, locationId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/pickup-locations/{locationId}/suspend · operationId: adminDelivery_suspendPickupLocation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/pickup-locations/{locationId}/suspend", path_params={"locationId": locationId}, body=body)

    def adminDelivery_verifyPickupLocation(self, locationId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/pickup-locations/{locationId}/verify · operationId: adminDelivery_verifyPickupLocation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/pickup-locations/{locationId}/verify", path_params={"locationId": locationId}, body=body)

    def adminDelivery_getPolicy(self) -> object:
        """GET /api/v1/admin/delivery/policy · operationId: adminDelivery_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/policy")

    def adminDelivery_updatePolicy(self, body: object) -> object:
        """PATCH /api/v1/admin/delivery/policy · operationId: adminDelivery_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/delivery/policy", body=body)

    def adminDelivery_listRules(self) -> object:
        """GET /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_listRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/pricing-rules")

    def adminDelivery_upsertRule(self, body: object) -> object:
        """POST /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_upsertRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/pricing-rules", body=body)

    def adminDelivery_listProviders(self) -> object:
        """GET /api/v1/admin/delivery/providers · operationId: adminDelivery_listProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/providers")

    def adminDelivery_createProvider(self, body: object) -> object:
        """POST /api/v1/admin/delivery/providers · operationId: adminDelivery_createProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/providers", body=body)

    def adminDelivery_updateProvider(self, providerId: str, body: object) -> object:
        """PATCH /api/v1/admin/delivery/providers/{providerId} · operationId: adminDelivery_updateProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/delivery/providers/{providerId}", path_params={"providerId": providerId}, body=body)

    def adminDelivery_providerReadiness(self, providerId: str) -> object:
        """GET /api/v1/admin/delivery/providers/{providerId}/readiness · operationId: adminDelivery_providerReadiness · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/providers/{providerId}/readiness", path_params={"providerId": providerId})

    def adminDelivery_listReturns(self) -> object:
        """GET /api/v1/admin/delivery/returns · operationId: adminDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/returns")

    def adminDelivery_listShipments(self) -> object:
        """GET /api/v1/admin/delivery/shipments · operationId: adminDelivery_listShipments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/shipments")

    def adminDelivery_cancelShipment(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/shipments/{shipmentId}/cancel · operationId: adminDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/cancel", path_params={"shipmentId": shipmentId}, body=body)

    def adminDelivery_markReadyForPickup(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup · operationId: adminDelivery_markReadyForPickup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup", path_params={"shipmentId": shipmentId}, body=body)

    def adminDelivery_syncShipment(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/admin/delivery/shipments/{shipmentId}/sync · operationId: adminDelivery_syncShipment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/sync", path_params={"shipmentId": shipmentId}, body=body)

    def adminDelivery_sweepDeadlines(self, body: object) -> object:
        """POST /api/v1/admin/delivery/sweeps/deadlines · operationId: adminDelivery_sweepDeadlines · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/sweeps/deadlines", body=body)

    def adminDelivery_sweepUncollected(self, body: object) -> object:
        """POST /api/v1/admin/delivery/sweeps/uncollected · operationId: adminDelivery_sweepUncollected · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/sweeps/uncollected", body=body)

    def adminDelivery_webhookHealth(self) -> object:
        """GET /api/v1/admin/delivery/webhooks/health · operationId: adminDelivery_webhookHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/webhooks/health")

    def adminDelivery_listZones(self) -> object:
        """GET /api/v1/admin/delivery/zones · operationId: adminDelivery_listZones · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/delivery/zones")

    def adminDelivery_upsertZone(self, body: object) -> object:
        """POST /api/v1/admin/delivery/zones · operationId: adminDelivery_upsertZone · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/delivery/zones", body=body)

    def admin_getEmailTemplates(self) -> object:
        """GET /api/v1/admin/email-templates · operationId: admin_getEmailTemplates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/email-templates")

    def admin_upsertEmailTemplate(self, name: str, body: object) -> object:
        """PUT /api/v1/admin/email-templates/{name} · operationId: admin_upsertEmailTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/email-templates/{name}", path_params={"name": name}, body=body)

    def platformFeatureControl_listFeatures(self) -> object:
        """GET /api/v1/admin/features · operationId: platformFeatureControl_listFeatures · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/features")

    def platformFeatureControl_getFeature(self, key: str) -> object:
        """GET /api/v1/admin/features/{key} · operationId: platformFeatureControl_getFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/features/{key}", path_params={"key": key})

    def platformFeatureControl_featureAudit(self, key: str) -> object:
        """GET /api/v1/admin/features/{key}/audit · operationId: platformFeatureControl_featureAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/features/{key}/audit", path_params={"key": key})

    def platformFeatureControl_betaFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/beta · operationId: platformFeatureControl_betaFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/beta", path_params={"key": key}, body=body)

    def platformFeatureControl_disableFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/disable · operationId: platformFeatureControl_disableFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/disable", path_params={"key": key}, body=body)

    def platformFeatureControl_enableFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/enable · operationId: platformFeatureControl_enableFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/enable", path_params={"key": key}, body=body)

    def platformFeatureControl_maintenanceFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/maintenance · operationId: platformFeatureControl_maintenanceFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/maintenance", path_params={"key": key}, body=body)

    def platformFeatureControl_restoreFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/restore · operationId: platformFeatureControl_restoreFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/restore", path_params={"key": key}, body=body)

    def platformFeatureControl_scheduleFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/schedule · operationId: platformFeatureControl_scheduleFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/schedule", path_params={"key": key}, body=body)

    def platformFeatureControl_suspendFeature(self, key: str, body: object) -> object:
        """POST /api/v1/admin/features/{key}/suspend · operationId: platformFeatureControl_suspendFeature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/{key}/suspend", path_params={"key": key}, body=body)

    def platformFeatureControl_globalAudit(self) -> object:
        """GET /api/v1/admin/features/audit · operationId: platformFeatureControl_globalAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/features/audit")

    def platformFeatureControl_syncRegistry(self, body: object) -> object:
        """POST /api/v1/admin/features/ops/registry/sync · operationId: platformFeatureControl_syncRegistry · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/ops/registry/sync", body=body)

    def platformFeatureControl_runScheduler(self, body: object) -> object:
        """POST /api/v1/admin/features/ops/scheduler/run · operationId: platformFeatureControl_runScheduler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/features/ops/scheduler/run", body=body)

    def admin_getFinancialOverview(self) -> object:
        """GET /api/v1/admin/financial-overview · operationId: admin_getFinancialOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/financial-overview")

    def adminFlight_supplierAdapterCatalogue(self) -> object:
        """GET /api/v1/admin/flights/adapters · operationId: adminFlight_supplierAdapterCatalogue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/adapters")

    def adminFlight_listBookings(self) -> object:
        """GET /api/v1/admin/flights/bookings · operationId: adminFlight_listBookings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/bookings")

    def adminFlight_getBooking(self, bookingRef: str) -> object:
        """GET /api/v1/admin/flights/bookings/{bookingRef} · operationId: adminFlight_getBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/bookings/{bookingRef}", path_params={"bookingRef": bookingRef})

    def adminFlight_retryFulfilment(self, bookingRef: str, body: object) -> object:
        """POST /api/v1/admin/flights/bookings/{bookingRef}/retry · operationId: adminFlight_retryFulfilment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/bookings/{bookingRef}/retry", path_params={"bookingRef": bookingRef}, body=body)

    def adminFlight_recordTickets(self, bookingRef: str, body: object) -> object:
        """POST /api/v1/admin/flights/bookings/{bookingRef}/tickets · operationId: adminFlight_recordTickets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/bookings/{bookingRef}/tickets", path_params={"bookingRef": bookingRef}, body=body)

    def adminFlight_dashboard(self) -> object:
        """GET /api/v1/admin/flights/dashboard · operationId: adminFlight_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/dashboard")

    def adminFlight_listMarkupRules(self) -> object:
        """GET /api/v1/admin/flights/markup-rules · operationId: adminFlight_listMarkupRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/markup-rules")

    def adminFlight_createMarkupRule(self, body: object) -> object:
        """POST /api/v1/admin/flights/markup-rules · operationId: adminFlight_createMarkupRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/markup-rules", body=body)

    def adminFlight_updateMarkupRule(self, ruleId: str, body: object) -> object:
        """PATCH /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_updateMarkupRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/flights/markup-rules/{ruleId}", path_params={"ruleId": ruleId}, body=body)

    def adminFlight_deleteMarkupRule(self, ruleId: str) -> object:
        """DELETE /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_deleteMarkupRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/admin/flights/markup-rules/{ruleId}", path_params={"ruleId": ruleId})

    def adminFlight_reconcilePendingPayments(self, body: object) -> object:
        """POST /api/v1/admin/flights/payments/reconcile · operationId: adminFlight_reconcilePendingPayments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/payments/reconcile", body=body)

    def adminFlight_failureReport(self) -> object:
        """GET /api/v1/admin/flights/reports/failures · operationId: adminFlight_failureReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/reports/failures")

    def adminFlight_revenueReport(self) -> object:
        """GET /api/v1/admin/flights/reports/revenue · operationId: adminFlight_revenueReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/reports/revenue")

    def adminFlight_listRefundRequests(self) -> object:
        """GET /api/v1/admin/flights/requests · operationId: adminFlight_listRefundRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/requests")

    def adminFlight_completeRefund(self, requestId: str, body: object) -> object:
        """POST /api/v1/admin/flights/requests/{requestId}/complete-refund · operationId: adminFlight_completeRefund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/requests/{requestId}/complete-refund", path_params={"requestId": requestId}, body=body)

    def adminFlight_decideRefund(self, requestId: str, body: object) -> object:
        """POST /api/v1/admin/flights/requests/{requestId}/decision · operationId: adminFlight_decideRefund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/requests/{requestId}/decision", path_params={"requestId": requestId}, body=body)

    def adminFlight_listSuppliers(self) -> object:
        """GET /api/v1/admin/flights/suppliers · operationId: adminFlight_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/suppliers")

    def adminFlight_updateSupplier(self, code: str, body: object) -> object:
        """PATCH /api/v1/admin/flights/suppliers/{code} · operationId: adminFlight_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/flights/suppliers/{code}", path_params={"code": code}, body=body)

    def adminFlight_saveCredentials(self, code: str, body: object) -> object:
        """PUT /api/v1/admin/flights/suppliers/{code}/credentials · operationId: adminFlight_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/flights/suppliers/{code}/credentials", path_params={"code": code}, body=body)

    def adminFlight_testConnection(self, code: str, body: object) -> object:
        """POST /api/v1/admin/flights/suppliers/{code}/test · operationId: adminFlight_testConnection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/suppliers/{code}/test", path_params={"code": code}, body=body)

    def adminFlight_probeCoverage(self, code: str, body: object) -> object:
        """POST /api/v1/admin/flights/suppliers/{code}/verify · operationId: adminFlight_probeCoverage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/suppliers/{code}/verify", path_params={"code": code}, body=body)

    def adminFlight_listSupplierTransactions(self) -> object:
        """GET /api/v1/admin/flights/transactions · operationId: adminFlight_listSupplierTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/flights/transactions")

    def adminFlight_reconcileTransaction(self, transactionId: str, body: object) -> object:
        """POST /api/v1/admin/flights/transactions/{transactionId}/reconcile · operationId: adminFlight_reconcileTransaction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/flights/transactions/{transactionId}/reconcile", path_params={"transactionId": transactionId}, body=body)

    def globalLogistics_get_country_agents(self, country: str) -> object:
        """GET /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_get_country_agents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/global-logistics/{country}/agents", path_params={"country": country})

    def globalLogistics_post_country_agents(self, country: str, body: object) -> object:
        """POST /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_post_country_agents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/global-logistics/{country}/agents", path_params={"country": country}, body=body)

    def globalLogistics_get_country_grants(self, country: str) -> object:
        """GET /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_get_country_grants · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/global-logistics/{country}/grants", path_params={"country": country})

    def globalLogistics_put_country_grants(self, country: str, body: object) -> object:
        """PUT /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_put_country_grants · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/global-logistics/{country}/grants", path_params={"country": country}, body=body)

    def globalLogistics_get_country_rates(self, country: str) -> object:
        """GET /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_get_country_rates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/global-logistics/{country}/rates", path_params={"country": country})

    def globalLogistics_post_country_rates(self, country: str, body: object) -> object:
        """POST /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_post_country_rates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/global-logistics/{country}/rates", path_params={"country": country}, body=body)

    def globalLogistics_post_country_rates_id_deactivate(self, country: str, id: str, body: object) -> object:
        """POST /api/v1/admin/global-logistics/{country}/rates/{id}/deactivate · operationId: globalLogistics_post_country_rates_id_deactivate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/global-logistics/{country}/rates/{id}/deactivate", path_params={"country": country, "id": id}, body=body)

    def admin_getGoogleAdsSettings(self) -> object:
        """GET /api/v1/admin/google-ads · operationId: admin_getGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/google-ads")

    def admin_updateGoogleAdsSettings(self, body: object) -> object:
        """PUT /api/v1/admin/google-ads · operationId: admin_updateGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/google-ads", body=body)

    def admin_googleAdsEventBreakdown(self) -> object:
        """GET /api/v1/admin/google-ads/events · operationId: admin_googleAdsEventBreakdown · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/google-ads/events")

    def admin_disconnectGoogleAds(self) -> object:
        """DELETE /api/v1/admin/google-ads/oauth · operationId: admin_disconnectGoogleAds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/admin/google-ads/oauth")

    def admin_googleAdsOAuthCallback(self) -> object:
        """GET /api/v1/admin/google-ads/oauth/callback · operationId: admin_googleAdsOAuthCallback · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/google-ads/oauth/callback")

    def admin_startGoogleAdsOAuth(self, body: object) -> object:
        """POST /api/v1/admin/google-ads/oauth/start · operationId: admin_startGoogleAdsOAuth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/google-ads/oauth/start", body=body)

    def admin_googleAdsReport(self) -> object:
        """GET /api/v1/admin/google-ads/report · operationId: admin_googleAdsReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/google-ads/report")

    def admin_verifyGoogleAds(self, body: object) -> object:
        """POST /api/v1/admin/google-ads/verify · operationId: admin_verifyGoogleAds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/google-ads/verify", body=body)

    def admin_getGoogleAnalyticsSettings(self) -> object:
        """GET /api/v1/admin/google-analytics · operationId: admin_getGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/google-analytics")

    def admin_updateGoogleAnalyticsSettings(self, body: object) -> object:
        """PUT /api/v1/admin/google-analytics · operationId: admin_updateGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/google-analytics", body=body)

    def admin_saveGoogleAnalyticsCredentials(self, body: object) -> object:
        """PUT /api/v1/admin/google-analytics/credentials · operationId: admin_saveGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/google-analytics/credentials", body=body)

    def admin_removeGoogleAnalyticsCredentials(self) -> object:
        """DELETE /api/v1/admin/google-analytics/credentials · operationId: admin_removeGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/admin/google-analytics/credentials")

    def admin_getGoogleAnalyticsReport(self) -> object:
        """GET /api/v1/admin/google-analytics/report · operationId: admin_getGoogleAnalyticsReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/google-analytics/report")

    def admin_testGoogleAnalyticsConnection(self, body: object) -> object:
        """POST /api/v1/admin/google-analytics/test · operationId: admin_testGoogleAnalyticsConnection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/google-analytics/test", body=body)

    def homepageBuilder_get_(self) -> object:
        """GET /api/v1/admin/homepage-builder · operationId: homepageBuilder_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/homepage-builder")

    def homepageBuilder_put_admin_access(self, body: object) -> object:
        """PUT /api/v1/admin/homepage-builder/admin-access · operationId: homepageBuilder_put_admin_access · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/homepage-builder/admin-access", body=body)

    def homepageBuilder_get_audit(self) -> object:
        """GET /api/v1/admin/homepage-builder/audit · operationId: homepageBuilder_get_audit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/homepage-builder/audit")

    def homepageBuilder_put_draft(self, body: object) -> object:
        """PUT /api/v1/admin/homepage-builder/draft · operationId: homepageBuilder_put_draft · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/homepage-builder/draft", body=body)

    def homepageBuilder_post_media(self, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/media · operationId: homepageBuilder_post_media · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/media", body=body)

    def homepageBuilder_get_options(self) -> object:
        """GET /api/v1/admin/homepage-builder/options · operationId: homepageBuilder_get_options · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/homepage-builder/options")

    def homepageBuilder_post_preview(self, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/preview · operationId: homepageBuilder_post_preview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/preview", body=body)

    def homepageBuilder_post_publish(self, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/publish · operationId: homepageBuilder_post_publish · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/publish", body=body)

    def homepageBuilder_post_schedule(self, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_post_schedule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/schedule", body=body)

    def homepageBuilder_delete_schedule(self) -> object:
        """DELETE /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_delete_schedule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/admin/homepage-builder/schedule")

    def homepageBuilder_get_templates(self) -> object:
        """GET /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_get_templates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/homepage-builder/templates")

    def homepageBuilder_post_templates(self, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_post_templates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/templates", body=body)

    def homepageBuilder_delete_templates_id(self, id: str) -> object:
        """DELETE /api/v1/admin/homepage-builder/templates/{id} · operationId: homepageBuilder_delete_templates_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/admin/homepage-builder/templates/{id}", path_params={"id": id})

    def homepageBuilder_post_unpublish(self, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/unpublish · operationId: homepageBuilder_post_unpublish · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/unpublish", body=body)

    def homepageBuilder_get_versions(self) -> object:
        """GET /api/v1/admin/homepage-builder/versions · operationId: homepageBuilder_get_versions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/homepage-builder/versions")

    def homepageBuilder_post_versions_id_restore(self, id: str, body: object) -> object:
        """POST /api/v1/admin/homepage-builder/versions/{id}/restore · operationId: homepageBuilder_post_versions_id_restore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/homepage-builder/versions/{id}/restore", path_params={"id": id}, body=body)

    def adminKnowledge_get_history(self) -> object:
        """GET /api/v1/admin/knowledge/history · operationId: adminKnowledge_get_history · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/history")

    def adminKnowledge_get_ledger(self) -> object:
        """GET /api/v1/admin/knowledge/ledger · operationId: adminKnowledge_get_ledger · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/ledger")

    def adminKnowledge_get_ledger_entityType_entityId_history(self, entityType: str, entityId: str) -> object:
        """GET /api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history · operationId: adminKnowledge_get_ledger_entityType_entityId_history · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history", path_params={"entityType": entityType, "entityId": entityId})

    def adminKnowledge_get_query_insights(self) -> object:
        """GET /api/v1/admin/knowledge/query-insights · operationId: adminKnowledge_get_query_insights · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/query-insights")

    def adminKnowledge_post_query_insights_synonym(self, body: object) -> object:
        """POST /api/v1/admin/knowledge/query-insights/synonym · operationId: adminKnowledge_post_query_insights_synonym · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/knowledge/query-insights/synonym", body=body)

    def adminKnowledge_post_rebuild(self, body: object) -> object:
        """POST /api/v1/admin/knowledge/rebuild · operationId: adminKnowledge_post_rebuild · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/knowledge/rebuild", body=body)

    def adminKnowledge_get_records(self) -> object:
        """GET /api/v1/admin/knowledge/records · operationId: adminKnowledge_get_records · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/records")

    def adminKnowledge_get_records_entityType_entityId(self, entityType: str, entityId: str) -> object:
        """GET /api/v1/admin/knowledge/records/{entityType}/{entityId} · operationId: adminKnowledge_get_records_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/records/{entityType}/{entityId}", path_params={"entityType": entityType, "entityId": entityId})

    def adminKnowledge_post_retry_failed(self, body: object) -> object:
        """POST /api/v1/admin/knowledge/retry-failed · operationId: adminKnowledge_post_retry_failed · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/knowledge/retry-failed", body=body)

    def adminKnowledge_get_semantic_search(self) -> object:
        """GET /api/v1/admin/knowledge/semantic-search · operationId: adminKnowledge_get_semantic_search · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/semantic-search")

    def adminKnowledge_get_status(self) -> object:
        """GET /api/v1/admin/knowledge/status · operationId: adminKnowledge_get_status · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/knowledge/status")

    def adminKnowledge_post_sync_entity(self, body: object) -> object:
        """POST /api/v1/admin/knowledge/sync/entity · operationId: adminKnowledge_post_sync_entity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/knowledge/sync/entity", body=body)

    def adminKnowledge_post_sync_type(self, body: object) -> object:
        """POST /api/v1/admin/knowledge/sync/type · operationId: adminKnowledge_post_sync_type · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/knowledge/sync/type", body=body)

    def admin_getLaunchReadiness(self) -> object:
        """GET /api/v1/admin/launch-readiness · operationId: admin_getLaunchReadiness · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/launch-readiness")

    def admin_getMetaPixelSettings(self) -> object:
        """GET /api/v1/admin/meta-pixel · operationId: admin_getMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/meta-pixel")

    def admin_updateMetaPixelSettings(self, body: object) -> object:
        """PUT /api/v1/admin/meta-pixel · operationId: admin_updateMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/meta-pixel", body=body)

    def mobilityAdmin_get_catalog(self) -> object:
        """GET /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_get_catalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/mobility/catalog")

    def mobilityAdmin_post_catalog(self, body: object) -> object:
        """POST /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_post_catalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/mobility/catalog", body=body)

    def mobilityAdmin_patch_catalog_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/admin/mobility/catalog/{id} · operationId: mobilityAdmin_patch_catalog_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/admin/mobility/catalog/{id}", path_params={"id": id}, body=body)

    def mobilityAdmin_get_commissions(self) -> object:
        """GET /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_get_commissions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/mobility/commissions")

    def mobilityAdmin_post_commissions(self, body: object) -> object:
        """POST /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_post_commissions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/mobility/commissions", body=body)

    def mobilityAdmin_get_listings(self) -> object:
        """GET /api/v1/admin/mobility/listings · operationId: mobilityAdmin_get_listings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/mobility/listings")

    def mobilityAdmin_post_listings_id_feature(self, id: str, body: object) -> object:
        """POST /api/v1/admin/mobility/listings/{id}/feature · operationId: mobilityAdmin_post_listings_id_feature · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/mobility/listings/{id}/feature", path_params={"id": id}, body=body)

    def mobilityAdmin_post_listings_id_review(self, id: str, body: object) -> object:
        """POST /api/v1/admin/mobility/listings/{id}/review · operationId: mobilityAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/mobility/listings/{id}/review", path_params={"id": id}, body=body)

    def admin_moderationQueueHandler(self) -> object:
        """GET /api/v1/admin/moderation · operationId: admin_moderationQueueHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/moderation")

    def admin_adminModerateMessage(self, messageId: str, body: object) -> object:
        """PUT /api/v1/admin/moderation/messages/{messageId} · operationId: admin_adminModerateMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/moderation/messages/{messageId}", path_params={"messageId": messageId}, body=body)

    def admin_adminModerateReview(self, reviewId: str, body: object) -> object:
        """PUT /api/v1/admin/moderation/reviews/{reviewId} · operationId: admin_adminModerateReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/moderation/reviews/{reviewId}", path_params={"reviewId": reviewId}, body=body)

    def admin_getOperationsOverview(self) -> object:
        """GET /api/v1/admin/operations-overview · operationId: admin_getOperationsOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/operations-overview")

    def admin_getPermissionMatrix(self) -> object:
        """GET /api/v1/admin/permissions · operationId: admin_getPermissionMatrix · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/permissions")

    def admin_getQueueStatus(self) -> object:
        """GET /api/v1/admin/queue-status · operationId: admin_getQueueStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/queue-status")

    def admin_getDeadLetterJobs(self, queue: str) -> object:
        """GET /api/v1/admin/queues/{queue}/dead-letter · operationId: admin_getDeadLetterJobs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/queues/{queue}/dead-letter", path_params={"queue": queue})

    def admin_replayDeadLetterJob(self, queue: str, jobId: str, body: object) -> object:
        """POST /api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay · operationId: admin_replayDeadLetterJob · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay", path_params={"queue": queue, "jobId": jobId}, body=body)

    def admin_exportFinancialSummaryCsv(self) -> object:
        """GET /api/v1/admin/reports/financial-summary.csv · operationId: admin_exportFinancialSummaryCsv · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/reports/financial-summary.csv")

    def admin_getPayoutSummary(self) -> object:
        """GET /api/v1/admin/reports/payouts · operationId: admin_getPayoutSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/reports/payouts")

    def admin_getRetentionCohorts(self) -> object:
        """GET /api/v1/admin/reports/retention · operationId: admin_getRetentionCohorts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/reports/retention")

    def admin_getRevenueSeries(self) -> object:
        """GET /api/v1/admin/reports/revenue · operationId: admin_getRevenueSeries · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/reports/revenue")

    def admin_getTaxSummary(self) -> object:
        """GET /api/v1/admin/reports/tax · operationId: admin_getTaxSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/reports/tax")

    def adminRetail_platformAuditMovements(self) -> object:
        """GET /api/v1/admin/retail/audit-movements · operationId: adminRetail_platformAuditMovements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/retail/audit-movements")

    def adminRetail_listDemos(self) -> object:
        """GET /api/v1/admin/retail/demo-batches · operationId: adminRetail_listDemos · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/retail/demo-batches")

    def adminRetail_purgeDemo(self, body: object) -> object:
        """POST /api/v1/admin/retail/demo/purge · operationId: adminRetail_purgeDemo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/retail/demo/purge", body=body)

    def adminRetail_platformOverview(self) -> object:
        """GET /api/v1/admin/retail/overview · operationId: adminRetail_platformOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/retail/overview")

    def adminRetail_runReconciliation(self, body: object) -> object:
        """POST /api/v1/admin/retail/reconcile · operationId: adminRetail_runReconciliation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/retail/reconcile", body=body)

    def adminRetail_platformRefunds(self) -> object:
        """GET /api/v1/admin/retail/refunds · operationId: adminRetail_platformRefunds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/retail/refunds")

    def adminRetail_platformTerminals(self) -> object:
        """GET /api/v1/admin/retail/terminals · operationId: adminRetail_platformTerminals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/retail/terminals")

    def adminRetail_suspendTerminal(self, id: str, body: object) -> object:
        """POST /api/v1/admin/retail/terminals/{id}/status · operationId: adminRetail_suspendTerminal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/retail/terminals/{id}/status", path_params={"id": id}, body=body)

    def adminRetail_platformTransactions(self) -> object:
        """GET /api/v1/admin/retail/transactions · operationId: adminRetail_platformTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/retail/transactions")

    def admin_getSettings(self) -> object:
        """GET /api/v1/admin/settings · operationId: admin_getSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/settings")

    def admin_upsertSetting(self, key: str, body: object) -> object:
        """PUT /api/v1/admin/settings/{key} · operationId: admin_upsertSetting · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/settings/{key}", path_params={"key": key}, body=body)

    def admin_getPlatformStats(self) -> object:
        """GET /api/v1/admin/stats · operationId: admin_getPlatformStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/stats")

    def supplierAdmin_get_(self) -> object:
        """GET /api/v1/admin/suppliers · operationId: supplierAdmin_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/suppliers")

    def supplierAdmin_get_id(self, id: str) -> object:
        """GET /api/v1/admin/suppliers/{id} · operationId: supplierAdmin_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/suppliers/{id}", path_params={"id": id})

    def supplierAdmin_post_id_status(self, id: str, body: object) -> object:
        """POST /api/v1/admin/suppliers/{id}/status · operationId: supplierAdmin_post_id_status · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/suppliers/{id}/status", path_params={"id": id}, body=body)

    def supplierAdmin_get_documents_documentId_download(self, documentId: str) -> object:
        """GET /api/v1/admin/suppliers/documents/{documentId}/download · operationId: supplierAdmin_get_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/suppliers/documents/{documentId}/download", path_params={"documentId": documentId})

    def supplierAdmin_post_documents_documentId_review(self, documentId: str, body: object) -> object:
        """POST /api/v1/admin/suppliers/documents/{documentId}/review · operationId: supplierAdmin_post_documents_documentId_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/suppliers/documents/{documentId}/review", path_params={"documentId": documentId}, body=body)

    def supplierAdmin_post_listings_id_review(self, id: str, body: object) -> object:
        """POST /api/v1/admin/suppliers/listings/{id}/review · operationId: supplierAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/suppliers/listings/{id}/review", path_params={"id": id}, body=body)

    def supplierAdmin_get_listings_pending(self) -> object:
        """GET /api/v1/admin/suppliers/listings/pending · operationId: supplierAdmin_get_listings_pending · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/suppliers/listings/pending")

    def admin_sweepAbandonedCarts(self, body: object) -> object:
        """POST /api/v1/admin/sweep/abandoned-carts · operationId: admin_sweepAbandonedCarts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/sweep/abandoned-carts", body=body)

    def admin_sweepOutOfStock(self, body: object) -> object:
        """POST /api/v1/admin/sweep/out-of-stock · operationId: admin_sweepOutOfStock · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/admin/sweep/out-of-stock", body=body)

    def admin_getSystemHealth(self) -> object:
        """GET /api/v1/admin/system-health · operationId: admin_getSystemHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/system-health")

    def admin_getTikTokPixelSettings(self) -> object:
        """GET /api/v1/admin/tiktok-pixel · operationId: admin_getTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/tiktok-pixel")

    def admin_updateTikTokPixelSettings(self, body: object) -> object:
        """PUT /api/v1/admin/tiktok-pixel · operationId: admin_updateTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/admin/tiktok-pixel", body=body)

    def admin_getTikTokPixelDiagnostics(self) -> object:
        """GET /api/v1/admin/tiktok-pixel/diagnostics · operationId: admin_getTikTokPixelDiagnostics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/admin/tiktok-pixel/diagnostics")

    def adr_get_(self) -> object:
        """GET /api/v1/adrs · operationId: adr_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/adrs")

    def adr_post_(self, body: object) -> object:
        """POST /api/v1/adrs · operationId: adr_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/adrs", body=body)

    def adr_get_id(self, id: str) -> object:
        """GET /api/v1/adrs/{id} · operationId: adr_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/adrs/{id}", path_params={"id": id})

    def adr_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/adrs/{id} · operationId: adr_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/adrs/{id}", path_params={"id": id}, body=body)

    def adr_delete_id(self, id: str) -> object:
        """DELETE /api/v1/adrs/{id} · operationId: adr_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/adrs/{id}", path_params={"id": id})

    def adr_get_search(self) -> object:
        """GET /api/v1/adrs/search · operationId: adr_get_search · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/adrs/search")

    def affiliate_updateAffiliateAccountStatus(self, affiliateId: str, body: object) -> object:
        """PUT /api/v1/affiliate/admin/accounts/{affiliateId}/status · operationId: affiliate_updateAffiliateAccountStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/affiliate/admin/accounts/{affiliateId}/status", path_params={"affiliateId": affiliateId}, body=body)

    def affiliate_updateAffiliatePolicy(self, body: object) -> object:
        """PUT /api/v1/affiliate/admin/policy · operationId: affiliate_updateAffiliatePolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/affiliate/admin/policy", body=body)

    def affiliate_reviewAffiliateProduct(self, productId: str, body: object) -> object:
        """PUT /api/v1/affiliate/admin/products/{productId}/review · operationId: affiliate_reviewAffiliateProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/affiliate/admin/products/{productId}/review", path_params={"productId": productId}, body=body)

    def affiliate_adminListReferrals(self) -> object:
        """GET /api/v1/affiliate/admin/referrals · operationId: affiliate_adminListReferrals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/admin/referrals")

    def affiliate_adminApproveReferral(self, id: str, body: object) -> object:
        """POST /api/v1/affiliate/admin/referrals/{id}/approve · operationId: affiliate_adminApproveReferral · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/affiliate/admin/referrals/{id}/approve", path_params={"id": id}, body=body)

    def affiliate_adminRejectReferral(self, id: str, body: object) -> object:
        """POST /api/v1/affiliate/admin/referrals/{id}/reject · operationId: affiliate_adminRejectReferral · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/affiliate/admin/referrals/{id}/reject", path_params={"id": id}, body=body)

    def affiliate_getAffiliateAdminSettings(self) -> object:
        """GET /api/v1/affiliate/admin/settings · operationId: affiliate_getAffiliateAdminSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/admin/settings")

    def affiliate_eligibleProducts(self) -> object:
        """GET /api/v1/affiliate/eligible-products · operationId: affiliate_eligibleProducts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/affiliate/eligible-products")

    def affiliate_generateLink(self, body: object) -> object:
        """POST /api/v1/affiliate/links · operationId: affiliate_generateLink · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/affiliate/links", body=body)

    def affiliate_myLinks(self) -> object:
        """GET /api/v1/affiliate/my-links · operationId: affiliate_myLinks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/my-links")

    def affiliate_myPayouts(self) -> object:
        """GET /api/v1/affiliate/my-payouts · operationId: affiliate_myPayouts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/my-payouts")

    def affiliate_getMyProgram(self) -> object:
        """GET /api/v1/affiliate/my-program · operationId: affiliate_getMyProgram · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/my-program")

    def affiliate_myReferrals(self) -> object:
        """GET /api/v1/affiliate/my-referrals · operationId: affiliate_myReferrals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/my-referrals")

    def affiliate_requestPayout(self, body: object) -> object:
        """POST /api/v1/affiliate/payouts · operationId: affiliate_requestPayout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/affiliate/payouts", body=body)

    def affiliate_listPrograms(self) -> object:
        """GET /api/v1/affiliate/programs · operationId: affiliate_listPrograms · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/affiliate/programs")

    def affiliate_createOrUpdateProgram(self, body: object) -> object:
        """POST /api/v1/affiliate/programs · operationId: affiliate_createOrUpdateProgram · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/affiliate/programs", body=body)

    def affiliate_getProgram(self, id: str) -> object:
        """GET /api/v1/affiliate/programs/{id} · operationId: affiliate_getProgram · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/affiliate/programs/{id}", path_params={"id": id})

    def affiliate_resolveLink(self, code: str) -> object:
        """GET /api/v1/affiliate/r/{code} · operationId: affiliate_resolveLink · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/affiliate/r/{code}", path_params={"code": code})

    def affiliate_getVendorSettings(self) -> object:
        """GET /api/v1/affiliate/vendor-settings · operationId: affiliate_getVendorSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/affiliate/vendor-settings")

    def affiliate_updateVendorSettings(self, body: object) -> object:
        """PUT /api/v1/affiliate/vendor-settings · operationId: affiliate_updateVendorSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/affiliate/vendor-settings", body=body)

    def aiAgentMarketplace_listInstallations(self) -> object:
        """GET /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/agent-marketplace/installations")

    def aiAgentMarketplace_installListing(self, body: object) -> object:
        """POST /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_installListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/agent-marketplace/installations", body=body)

    def aiAgentMarketplace_listListings(self) -> object:
        """GET /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_listListings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/agent-marketplace/listings")

    def aiAgentMarketplace_createListing(self, body: object) -> object:
        """POST /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_createListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/agent-marketplace/listings", body=body)

    def aiAgentMarketplace_approveListing(self, id: str, body: object) -> object:
        """POST /api/v1/agent-marketplace/listings/{id}/approve · operationId: aiAgentMarketplace_approveListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/agent-marketplace/listings/{id}/approve", path_params={"id": id}, body=body)

    def aiAgent_publicMessage(self, body: object) -> object:
        """POST /api/v1/ai-agent/public/messages · operationId: aiAgent_publicMessage · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/ai-agent/public/messages", body=body)

    def aiAgent_health(self) -> object:
        """GET /api/v1/ai-agent/runtime/health · operationId: aiAgent_health · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-agent/runtime/health")

    def aiAgent_listSessions(self) -> object:
        """GET /api/v1/ai-agent/sessions · operationId: aiAgent_listSessions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-agent/sessions")

    def aiAgent_createSession(self, body: object) -> object:
        """POST /api/v1/ai-agent/sessions · operationId: aiAgent_createSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agent/sessions", body=body)

    def aiAgent_history(self, sessionId: str) -> object:
        """GET /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_history · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-agent/sessions/{sessionId}/messages", path_params={"sessionId": sessionId})

    def aiAgent_sendMessage(self, sessionId: str, body: object) -> object:
        """POST /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_sendMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages", path_params={"sessionId": sessionId}, body=body)

    def aiAgent_approve(self, sessionId: str, messageId: str, body: object) -> object:
        """POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve · operationId: aiAgent_approve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve", path_params={"sessionId": sessionId, "messageId": messageId}, body=body)

    def aiAgent_approve_2(self, sessionId: str, messageId: str, body: object) -> object:
        """POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm · operationId: aiAgent_approve_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm", path_params={"sessionId": sessionId, "messageId": messageId}, body=body)

    def aiAgent_tools(self) -> object:
        """GET /api/v1/ai-agent/tools · operationId: aiAgent_tools · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-agent/tools")

    def aiAgentOs_listMemories(self, agentId: str) -> object:
        """GET /api/v1/ai-agents/agents/{agentId}/memories · operationId: aiAgentOs_listMemories · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-agents/agents/{agentId}/memories", path_params={"agentId": agentId})

    def aiAgentOs_registerWorkforce(self, body: object) -> object:
        """POST /api/v1/ai-agents/customer-care-workforce · operationId: aiAgentOs_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/customer-care-workforce", body=body)

    def aiAgentOs_listDepartments(self) -> object:
        """GET /api/v1/ai-agents/departments · operationId: aiAgentOs_listDepartments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-agents/departments")

    def aiAgentOs_createDepartment(self, body: object) -> object:
        """POST /api/v1/ai-agents/departments · operationId: aiAgentOs_createDepartment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/departments", body=body)

    def aiAgentOs_addMemory(self, body: object) -> object:
        """POST /api/v1/ai-agents/memories · operationId: aiAgentOs_addMemory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/memories", body=body)

    def aiAgentOs_recordMetric(self, body: object) -> object:
        """POST /api/v1/ai-agents/metrics · operationId: aiAgentOs_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/metrics", body=body)

    def aiAgentOs_grantPermission(self, body: object) -> object:
        """POST /api/v1/ai-agents/permissions · operationId: aiAgentOs_grantPermission · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/permissions", body=body)

    def aiAgentOs_addPromptVersion(self, body: object) -> object:
        """POST /api/v1/ai-agents/prompt-versions · operationId: aiAgentOs_addPromptVersion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/prompt-versions", body=body)

    def aiAgentOs_openSession(self, body: object) -> object:
        """POST /api/v1/ai-agents/sessions · operationId: aiAgentOs_openSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/sessions", body=body)

    def aiAgentOs_handoff(self, id: str, body: object) -> object:
        """POST /api/v1/ai-agents/sessions/{id}/handoff · operationId: aiAgentOs_handoff · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/sessions/{id}/handoff", path_params={"id": id}, body=body)

    def aiAgentOs_addTool(self, body: object) -> object:
        """POST /api/v1/ai-agents/tools · operationId: aiAgentOs_addTool · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/tools", body=body)

    def aiAgentOs_visualDiscovery(self, body: object) -> object:
        """POST /api/v1/ai-agents/visual-discovery · operationId: aiAgentOs_visualDiscovery · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-agents/visual-discovery", body=body)

    def aiAuditLog_get_(self) -> object:
        """GET /api/v1/ai-audit-logs · operationId: aiAuditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-audit-logs")

    def aiAuditLog_post_(self, body: object) -> object:
        """POST /api/v1/ai-audit-logs · operationId: aiAuditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-audit-logs", body=body)

    def aiAuditLog_get_id(self, id: str) -> object:
        """GET /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-audit-logs/{id}", path_params={"id": id})

    def aiAuditLog_delete_id(self, id: str) -> object:
        """DELETE /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ai-audit-logs/{id}", path_params={"id": id})

    def aiAuditLog_get_by_date(self) -> object:
        """GET /api/v1/ai-audit-logs/by-date · operationId: aiAuditLog_get_by_date · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-audit-logs/by-date")

    def aiAuditLog_get_high_risk(self) -> object:
        """GET /api/v1/ai-audit-logs/high-risk · operationId: aiAuditLog_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-audit-logs/high-risk")

    def commerceAssistant_feedbackHandler(self, messageId: str, body: object) -> object:
        """POST /api/v1/ai-commerce-assistant/messages/{messageId}/feedback · operationId: commerceAssistant_feedbackHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-commerce-assistant/messages/{messageId}/feedback", path_params={"messageId": messageId}, body=body)

    def commerceAssistant_listSessionsHandler(self) -> object:
        """GET /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_listSessionsHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-commerce-assistant/sessions")

    def commerceAssistant_createSessionHandler(self, body: object) -> object:
        """POST /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_createSessionHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-commerce-assistant/sessions", body=body)

    def commerceAssistant_getSessionHandler(self, sessionKey: str) -> object:
        """GET /api/v1/ai-commerce-assistant/sessions/{sessionKey} · operationId: commerceAssistant_getSessionHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}", path_params={"sessionKey": sessionKey})

    def commerceAssistant_escalateHandler(self, sessionKey: str, body: object) -> object:
        """POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate · operationId: commerceAssistant_escalateHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate", path_params={"sessionKey": sessionKey}, body=body)

    def commerceAssistant_sendMessageHandler(self, sessionKey: str, body: object) -> object:
        """POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages · operationId: commerceAssistant_sendMessageHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages", path_params={"sessionKey": sessionKey}, body=body)

    def aiCommunityAssistant_get_(self) -> object:
        """GET /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-community-assistants")

    def aiCommunityAssistant_post_(self, body: object) -> object:
        """POST /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-community-assistants", body=body)

    def aiCommunityAssistant_get_id(self, id: str) -> object:
        """GET /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-community-assistants/{id}", path_params={"id": id})

    def aiCommunityAssistant_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ai-community-assistants/{id}", path_params={"id": id}, body=body)

    def aiCommunityAssistant_delete_id(self, id: str) -> object:
        """DELETE /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ai-community-assistants/{id}", path_params={"id": id})

    def aiCommunityAssistant_patch_id_toggle(self, id: str, body: object) -> object:
        """PATCH /api/v1/ai-community-assistants/{id}/toggle · operationId: aiCommunityAssistant_patch_id_toggle · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ai-community-assistants/{id}/toggle", path_params={"id": id}, body=body)

    def aiLearningAssistant_get_(self) -> object:
        """GET /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-learning-assistants")

    def aiLearningAssistant_post_(self, body: object) -> object:
        """POST /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-learning-assistants", body=body)

    def aiLearningAssistant_get_id(self, id: str) -> object:
        """GET /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-learning-assistants/{id}", path_params={"id": id})

    def aiLearningAssistant_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ai-learning-assistants/{id}", path_params={"id": id}, body=body)

    def aiLearningAssistant_delete_id(self, id: str) -> object:
        """DELETE /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ai-learning-assistants/{id}", path_params={"id": id})

    def aiModelVersion_get_(self) -> object:
        """GET /api/v1/ai-model-versions · operationId: aiModelVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-model-versions")

    def aiModelVersion_post_(self, body: object) -> object:
        """POST /api/v1/ai-model-versions · operationId: aiModelVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-model-versions", body=body)

    def aiModelVersion_get_id(self, id: str) -> object:
        """GET /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-model-versions/{id}", path_params={"id": id})

    def aiModelVersion_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ai-model-versions/{id}", path_params={"id": id}, body=body)

    def aiModelVersion_delete_id(self, id: str) -> object:
        """DELETE /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ai-model-versions/{id}", path_params={"id": id})

    def aiModelVersion_get_latest_modelId(self, modelId: str) -> object:
        """GET /api/v1/ai-model-versions/latest/{modelId} · operationId: aiModelVersion_get_latest_modelId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-model-versions/latest/{modelId}", path_params={"modelId": modelId})

    def aiSOC_listAgents(self) -> object:
        """GET /api/v1/ai-soc/agents · operationId: aiSOC_listAgents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/agents")

    def aiSOC_spawnAgent(self, body: object) -> object:
        """POST /api/v1/ai-soc/agents · operationId: aiSOC_spawnAgent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/agents", body=body)

    def aiSOC_heartbeatAgent(self, id: str, body: object) -> object:
        """POST /api/v1/ai-soc/agents/{id}/heartbeat · operationId: aiSOC_heartbeatAgent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/agents/{id}/heartbeat", path_params={"id": id}, body=body)

    def aiSOC_retireAgent(self, id: str, body: object) -> object:
        """POST /api/v1/ai-soc/agents/{id}/retire · operationId: aiSOC_retireAgent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/agents/{id}/retire", path_params={"id": id}, body=body)

    def aiSOC_upsertBehavior(self, body: object) -> object:
        """POST /api/v1/ai-soc/behavior-profiles · operationId: aiSOC_upsertBehavior · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/behavior-profiles", body=body)

    def aiSOC_dashboard(self) -> object:
        """GET /api/v1/ai-soc/dashboard · operationId: aiSOC_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/dashboard")

    def aiSOC_upsertDevice(self, body: object) -> object:
        """POST /api/v1/ai-soc/device-profiles · operationId: aiSOC_upsertDevice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/device-profiles", body=body)

    def aiSOC_listEvents(self) -> object:
        """GET /api/v1/ai-soc/events · operationId: aiSOC_listEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/events")

    def aiSOC_createEvent(self, body: object) -> object:
        """POST /api/v1/ai-soc/events · operationId: aiSOC_createEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/events", body=body)

    def aiSOC_listFeeds(self) -> object:
        """GET /api/v1/ai-soc/feeds · operationId: aiSOC_listFeeds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/feeds")

    def aiSOC_registerFeed(self, body: object) -> object:
        """POST /api/v1/ai-soc/feeds · operationId: aiSOC_registerFeed · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/feeds", body=body)

    def aiSOC_updateFeed(self, id: str, body: object) -> object:
        """PUT /api/v1/ai-soc/feeds/{id}/update · operationId: aiSOC_updateFeed · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ai-soc/feeds/{id}/update", path_params={"id": id}, body=body)

    def aiSOC_createIncident(self, body: object) -> object:
        """POST /api/v1/ai-soc/incidents · operationId: aiSOC_createIncident · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/incidents", body=body)

    def aiSOC_resolveIncident(self, id: str, body: object) -> object:
        """PUT /api/v1/ai-soc/incidents/{id}/resolve · operationId: aiSOC_resolveIncident · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ai-soc/incidents/{id}/resolve", path_params={"id": id}, body=body)

    def aiSOC_listPredictions(self) -> object:
        """GET /api/v1/ai-soc/predictions · operationId: aiSOC_listPredictions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/predictions")

    def aiSOC_createPrediction(self, body: object) -> object:
        """POST /api/v1/ai-soc/predictions · operationId: aiSOC_createPrediction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/predictions", body=body)

    def aiSOC_listReports(self) -> object:
        """GET /api/v1/ai-soc/reports · operationId: aiSOC_listReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/reports")

    def aiSOC_generateReport(self, body: object) -> object:
        """POST /api/v1/ai-soc/reports · operationId: aiSOC_generateReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/reports", body=body)

    def aiSOC_executeResponse(self, body: object) -> object:
        """POST /api/v1/ai-soc/responses · operationId: aiSOC_executeResponse · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-soc/responses", body=body)

    def aiSOC_userRisk(self, userId: str) -> object:
        """GET /api/v1/ai-soc/risk/users/{userId} · operationId: aiSOC_userRisk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-soc/risk/users/{userId}", path_params={"userId": userId})

    def aiTrainingDataset_get_(self) -> object:
        """GET /api/v1/ai-training-datasets · operationId: aiTrainingDataset_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-training-datasets")

    def aiTrainingDataset_post_(self, body: object) -> object:
        """POST /api/v1/ai-training-datasets · operationId: aiTrainingDataset_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-training-datasets", body=body)

    def aiTrainingDataset_get_id(self, id: str) -> object:
        """GET /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-training-datasets/{id}", path_params={"id": id})

    def aiTrainingDataset_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ai-training-datasets/{id}", path_params={"id": id}, body=body)

    def aiTrainingDataset_delete_id(self, id: str) -> object:
        """DELETE /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ai-training-datasets/{id}", path_params={"id": id})

    def aiTrainingDataset_get_by_size(self) -> object:
        """GET /api/v1/ai-training-datasets/by-size · operationId: aiTrainingDataset_get_by_size · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-training-datasets/by-size")

    def aiTrainingDataset_get_statistics(self) -> object:
        """GET /api/v1/ai-training-datasets/statistics · operationId: aiTrainingDataset_get_statistics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-training-datasets/statistics")

    def aiWorkforce_setAgentStatus(self, agentType: str, body: object) -> object:
        """PATCH /api/v1/ai-workforce/agents/{agentType} · operationId: aiWorkforce_setAgentStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/ai-workforce/agents/{agentType}", path_params={"agentType": agentType}, body=body)

    def aiWorkforce_setAgentTool(self, agentType: str, body: object) -> object:
        """PUT /api/v1/ai-workforce/agents/{agentType}/tools · operationId: aiWorkforce_setAgentTool · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ai-workforce/agents/{agentType}/tools", path_params={"agentType": agentType}, body=body)

    def aiWorkforce_auditTrail(self) -> object:
        """GET /api/v1/ai-workforce/audit · operationId: aiWorkforce_auditTrail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/audit")

    def aiWorkforce_autonomyOverview(self) -> object:
        """GET /api/v1/ai-workforce/autonomy · operationId: aiWorkforce_autonomyOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/autonomy")

    def aiWorkforce_listFindings(self) -> object:
        """GET /api/v1/ai-workforce/findings · operationId: aiWorkforce_listFindings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/findings")

    def aiWorkforce_resolveFinding(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/findings/{id}/resolve · operationId: aiWorkforce_resolveFinding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/findings/{id}/resolve", path_params={"id": id}, body=body)

    def aiWorkforce_listGoals(self) -> object:
        """GET /api/v1/ai-workforce/goals · operationId: aiWorkforce_listGoals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/goals")

    def aiWorkforce_createGoal(self, body: object) -> object:
        """POST /api/v1/ai-workforce/goals · operationId: aiWorkforce_createGoal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/goals", body=body)

    def aiWorkforce_getGoal(self, id: str) -> object:
        """GET /api/v1/ai-workforce/goals/{id} · operationId: aiWorkforce_getGoal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/goals/{id}", path_params={"id": id})

    def aiWorkforce_approveGoalPlan(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/goals/{id}/approve · operationId: aiWorkforce_approveGoalPlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/goals/{id}/approve", path_params={"id": id}, body=body)

    def aiWorkforce_cancelGoal(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/goals/{id}/cancel · operationId: aiWorkforce_cancelGoal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/goals/{id}/cancel", path_params={"id": id}, body=body)

    def aiWorkforce_rejectGoalPlan(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/goals/{id}/reject · operationId: aiWorkforce_rejectGoalPlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/goals/{id}/reject", path_params={"id": id}, body=body)

    def aiWorkforce_runGoal(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/goals/{id}/run · operationId: aiWorkforce_runGoal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/goals/{id}/run", path_params={"id": id}, body=body)

    def aiWorkforce_getHalt(self) -> object:
        """GET /api/v1/ai-workforce/halt · operationId: aiWorkforce_getHalt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/halt")

    def aiWorkforce_setHalt(self, body: object) -> object:
        """POST /api/v1/ai-workforce/halt · operationId: aiWorkforce_setHalt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/halt", body=body)

    def aiWorkforce_learningInsights(self) -> object:
        """GET /api/v1/ai-workforce/insights · operationId: aiWorkforce_learningInsights · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/insights")

    def aiWorkforce_listAgentMessages(self) -> object:
        """GET /api/v1/ai-workforce/messages · operationId: aiWorkforce_listAgentMessages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/messages")

    def aiWorkforce_overview(self) -> object:
        """GET /api/v1/ai-workforce/overview · operationId: aiWorkforce_overview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/overview")

    def aiWorkforce_runtimeStatus(self) -> object:
        """GET /api/v1/ai-workforce/runtime · operationId: aiWorkforce_runtimeStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/runtime")

    def aiWorkforce_resumeSession(self, sessionKey: str, body: object) -> object:
        """POST /api/v1/ai-workforce/sessions/{sessionKey}/resume · operationId: aiWorkforce_resumeSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/sessions/{sessionKey}/resume", path_params={"sessionKey": sessionKey}, body=body)

    def aiWorkforce_runSweep(self, body: object) -> object:
        """POST /api/v1/ai-workforce/sweep · operationId: aiWorkforce_runSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/sweep", body=body)

    def aiWorkforce_listTasks(self) -> object:
        """GET /api/v1/ai-workforce/tasks · operationId: aiWorkforce_listTasks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/tasks")

    def aiWorkforce_submitTask(self, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks · operationId: aiWorkforce_submitTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks", body=body)

    def aiWorkforce_getTask(self, id: str) -> object:
        """GET /api/v1/ai-workforce/tasks/{id} · operationId: aiWorkforce_getTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai-workforce/tasks/{id}", path_params={"id": id})

    def aiWorkforce_approveTask(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks/{id}/approve · operationId: aiWorkforce_approveTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks/{id}/approve", path_params={"id": id}, body=body)

    def aiWorkforce_cancelTask(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks/{id}/cancel · operationId: aiWorkforce_cancelTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks/{id}/cancel", path_params={"id": id}, body=body)

    def aiWorkforce_handoffTask(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks/{id}/handoff · operationId: aiWorkforce_handoffTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks/{id}/handoff", path_params={"id": id}, body=body)

    def aiWorkforce_rejectTask(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks/{id}/reject · operationId: aiWorkforce_rejectTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks/{id}/reject", path_params={"id": id}, body=body)

    def aiWorkforce_runTask(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks/{id}/run · operationId: aiWorkforce_runTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks/{id}/run", path_params={"id": id}, body=body)

    def aiWorkforce_summarizeTask(self, id: str, body: object) -> object:
        """POST /api/v1/ai-workforce/tasks/{id}/summarize · operationId: aiWorkforce_summarizeTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai-workforce/tasks/{id}/summarize", path_params={"id": id}, body=body)

    def aiAssistant_capabilities(self) -> object:
        """GET /api/v1/ai/assistant/capabilities · operationId: aiAssistant_capabilities · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/ai/assistant/capabilities")

    def aiAssistant_health(self) -> object:
        """GET /api/v1/ai/assistant/health · operationId: aiAssistant_health · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/ai/assistant/health")

    def aiAssistant_clearHistory(self) -> object:
        """DELETE /api/v1/ai/assistant/history · operationId: aiAssistant_clearHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/ai/assistant/history")

    def aiAssistant_preferences(self) -> object:
        """GET /api/v1/ai/assistant/preferences · operationId: aiAssistant_preferences · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai/assistant/preferences")

    def aiAssistant_setPreferences(self, body: object) -> object:
        """POST /api/v1/ai/assistant/preferences · operationId: aiAssistant_setPreferences · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai/assistant/preferences", body=body)

    def aiAssistant_multimodalTurn(self, body: object) -> object:
        """POST /api/v1/ai/assistant/public/multimodal/turn · operationId: aiAssistant_multimodalTurn · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/ai/assistant/public/multimodal/turn", body=body)

    def aiAssistant_publicTurn(self, body: object) -> object:
        """POST /api/v1/ai/assistant/public/turn · operationId: aiAssistant_publicTurn · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/ai/assistant/public/turn", body=body)

    def aiAssistant_retentionPurge(self, body: object) -> object:
        """POST /api/v1/ai/assistant/retention/purge · operationId: aiAssistant_retentionPurge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai/assistant/retention/purge", body=body)

    def aiAssistant_sessions(self) -> object:
        """GET /api/v1/ai/assistant/sessions · operationId: aiAssistant_sessions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai/assistant/sessions")

    def aiAssistant_sessionHistory(self, id: str) -> object:
        """GET /api/v1/ai/assistant/sessions/{id} · operationId: aiAssistant_sessionHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ai/assistant/sessions/{id}", path_params={"id": id})

    def aiAssistant_confirm(self, id: str, messageId: str, body: object) -> object:
        """POST /api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm · operationId: aiAssistant_confirm · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm", path_params={"id": id, "messageId": messageId}, body=body)

    def aiAssistant_turn(self, body: object) -> object:
        """POST /api/v1/ai/assistant/turn · operationId: aiAssistant_turn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ai/assistant/turn", body=body)

    def amlTransactionMonitoring_get_(self) -> object:
        """GET /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/aml-monitoring")

    def amlTransactionMonitoring_post_(self, body: object) -> object:
        """POST /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/aml-monitoring", body=body)

    def amlTransactionMonitoring_get_id(self, id: str) -> object:
        """GET /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/aml-monitoring/{id}", path_params={"id": id})

    def amlTransactionMonitoring_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/aml-monitoring/{id}", path_params={"id": id}, body=body)

    def amlTransactionMonitoring_delete_id(self, id: str) -> object:
        """DELETE /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/aml-monitoring/{id}", path_params={"id": id})

    def amlTransactionMonitoring_get_high_risk(self) -> object:
        """GET /api/v1/aml-monitoring/high-risk · operationId: amlTransactionMonitoring_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/aml-monitoring/high-risk")

    def amlTransactionMonitoring_get_statistics(self) -> object:
        """GET /api/v1/aml-monitoring/statistics · operationId: amlTransactionMonitoring_get_statistics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/aml-monitoring/statistics")

    def analytics_listEvents(self) -> object:
        """GET /api/v1/analytics/admin/events · operationId: analytics_listEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/analytics/admin/events")

    def analytics_adminPlatformStats(self) -> object:
        """GET /api/v1/analytics/admin/stats · operationId: analytics_adminPlatformStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/analytics/admin/stats")

    def analytics_googleAdsConfig(self) -> object:
        """GET /api/v1/analytics/google-ads/config · operationId: analytics_googleAdsConfig · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/analytics/google-ads/config")

    def analytics_claimGoogleAdsConversions(self, body: object) -> object:
        """POST /api/v1/analytics/google-ads/conversions/claim · operationId: analytics_claimGoogleAdsConversions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/analytics/google-ads/conversions/claim", body=body)

    def analytics_googleAnalyticsConfig(self) -> object:
        """GET /api/v1/analytics/google-analytics/config · operationId: analytics_googleAnalyticsConfig · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/analytics/google-analytics/config")

    def analytics_claimGoogleAnalyticsEvents(self, body: object) -> object:
        """POST /api/v1/analytics/google-analytics/events/claim · operationId: analytics_claimGoogleAnalyticsEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/analytics/google-analytics/events/claim", body=body)

    def analytics_screenGoogleAnalyticsProducts(self) -> object:
        """GET /api/v1/analytics/google-analytics/products/screen · operationId: analytics_screenGoogleAnalyticsProducts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/analytics/google-analytics/products/screen")

    def analytics_metaPixelConfig(self) -> object:
        """GET /api/v1/analytics/meta-pixel/config · operationId: analytics_metaPixelConfig · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/analytics/meta-pixel/config")

    def analytics_claimMetaPixelConversions(self, body: object) -> object:
        """POST /api/v1/analytics/meta-pixel/conversions/claim · operationId: analytics_claimMetaPixelConversions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/analytics/meta-pixel/conversions/claim", body=body)

    def analytics_tiktokPixelConfig(self) -> object:
        """GET /api/v1/analytics/tiktok-pixel/config · operationId: analytics_tiktokPixelConfig · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/analytics/tiktok-pixel/config")

    def analytics_claimTikTokPixelConversions(self, body: object) -> object:
        """POST /api/v1/analytics/tiktok-pixel/conversions/claim · operationId: analytics_claimTikTokPixelConversions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/analytics/tiktok-pixel/conversions/claim", body=body)

    def analytics_reportTikTokPixelDiagnostics(self, body: object) -> object:
        """POST /api/v1/analytics/tiktok-pixel/diagnostics · operationId: analytics_reportTikTokPixelDiagnostics · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/analytics/tiktok-pixel/diagnostics", body=body)

    def analytics_trackEvent(self, body: object) -> object:
        """POST /api/v1/analytics/track · operationId: analytics_trackEvent · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/analytics/track", body=body)

    def analytics_vendorDashboard(self) -> object:
        """GET /api/v1/analytics/vendor/dashboard · operationId: analytics_vendorDashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/analytics/vendor/dashboard")

    def analytics_productPerformance(self, productId: str) -> object:
        """GET /api/v1/analytics/vendor/products/{productId} · operationId: analytics_productPerformance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/analytics/vendor/products/{productId}", path_params={"productId": productId})

    def animalMarketplace_getAnalytics(self) -> object:
        """GET /api/v1/animal-marketplace/analytics · operationId: animalMarketplace_getAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/animal-marketplace/analytics")

    def animalMarketplace_searchAssistant(self, body: object) -> object:
        """POST /api/v1/animal-marketplace/assistant/search · operationId: animalMarketplace_searchAssistant · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/animal-marketplace/assistant/search", body=body)

    def animalMarketplace_listAnimalListings(self) -> object:
        """GET /api/v1/animal-marketplace/listings · operationId: animalMarketplace_listAnimalListings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/animal-marketplace/listings")

    def animalMarketplace_getAnimalListing(self, productId: str) -> object:
        """GET /api/v1/animal-marketplace/listings/{productId} · operationId: animalMarketplace_getAnimalListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/animal-marketplace/listings/{productId}", path_params={"productId": productId})

    def animalMarketplace_reviewListing(self, productId: str, body: object) -> object:
        """POST /api/v1/animal-marketplace/listings/{productId}/review · operationId: animalMarketplace_reviewListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/animal-marketplace/listings/{productId}/review", path_params={"productId": productId}, body=body)

    def animalMarketplace_updateFulfillment(self, orderId: str, body: object) -> object:
        """POST /api/v1/animal-marketplace/orders/{orderId}/fulfillment · operationId: animalMarketplace_updateFulfillment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/animal-marketplace/orders/{orderId}/fulfillment", path_params={"orderId": orderId}, body=body)

    def animalMarketplace_getPolicy(self) -> object:
        """GET /api/v1/animal-marketplace/policy · operationId: animalMarketplace_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/animal-marketplace/policy")

    def animalMarketplace_upsertPolicy(self, body: object) -> object:
        """PUT /api/v1/animal-marketplace/policy · operationId: animalMarketplace_upsertPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/animal-marketplace/policy", body=body)

    def animalMarketplace_createAnimalListing(self, productId: str, body: object) -> object:
        """POST /api/v1/animal-marketplace/products/{productId}/listing · operationId: animalMarketplace_createAnimalListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/animal-marketplace/products/{productId}/listing", path_params={"productId": productId}, body=body)

    def animalMarketplace_reviewSeller(self, vendorId: str, body: object) -> object:
        """POST /api/v1/animal-marketplace/sellers/{vendorId}/review · operationId: animalMarketplace_reviewSeller · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/animal-marketplace/sellers/{vendorId}/review", path_params={"vendorId": vendorId}, body=body)

    def animalMarketplace_applySeller(self, body: object) -> object:
        """POST /api/v1/animal-marketplace/sellers/apply · operationId: animalMarketplace_applySeller · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/animal-marketplace/sellers/apply", body=body)

    def animalMarketplace_getMyEligibility(self) -> object:
        """GET /api/v1/animal-marketplace/sellers/me · operationId: animalMarketplace_getMyEligibility · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/animal-marketplace/sellers/me")

    def announcement_list(self) -> object:
        """GET /api/v1/announcements · operationId: announcement_list · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/announcements")

    def announcement_create_2(self, body: object) -> object:
        """POST /api/v1/announcements · operationId: announcement_create_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements", body=body)

    def announcement_update(self, id: str, body: object) -> object:
        """PUT /api/v1/announcements/{id} · operationId: announcement_update · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/announcements/{id}", path_params={"id": id}, body=body)

    def announcement_analytics(self, id: str) -> object:
        """GET /api/v1/announcements/{id}/analytics · operationId: announcement_analytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/announcements/{id}/analytics", path_params={"id": id})

    def announcement_click(self, id: str, body: object) -> object:
        """POST /api/v1/announcements/{id}/click · operationId: announcement_click · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/{id}/click", path_params={"id": id}, body=body)

    def announcement_dismiss(self, id: str, body: object) -> object:
        """POST /api/v1/announcements/{id}/dismiss · operationId: announcement_dismiss · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/{id}/dismiss", path_params={"id": id}, body=body)

    def announcement_dispatch(self, id: str, body: object) -> object:
        """POST /api/v1/announcements/{id}/dispatch · operationId: announcement_dispatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/{id}/dispatch", path_params={"id": id}, body=body)

    def announcement_impression(self, id: str, body: object) -> object:
        """POST /api/v1/announcements/{id}/impression · operationId: announcement_impression · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/{id}/impression", path_params={"id": id}, body=body)

    def announcement_preview(self, id: str) -> object:
        """GET /api/v1/announcements/{id}/preview · operationId: announcement_preview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/announcements/{id}/preview", path_params={"id": id})

    def announcement_setStatus(self, id: str, body: object) -> object:
        """POST /api/v1/announcements/{id}/status · operationId: announcement_setStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/{id}/status", path_params={"id": id}, body=body)

    def announcement_bar(self) -> object:
        """GET /api/v1/announcements/bar · operationId: announcement_bar · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/announcements/bar")

    def announcement_campaignAnalytics(self, campaign: str) -> object:
        """GET /api/v1/announcements/campaigns/{campaign}/analytics · operationId: announcement_campaignAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/announcements/campaigns/{campaign}/analytics", path_params={"campaign": campaign})

    def announcement_campaignClick(self, body: object) -> object:
        """POST /api/v1/announcements/click · operationId: announcement_campaignClick · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/click", body=body)

    def announcement_create(self, body: object) -> object:
        """POST /api/v1/announcements/vendors/me · operationId: announcement_create · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/announcements/vendors/me", body=body)

    def anomalyDetection_get_(self) -> object:
        """GET /api/v1/anomaly-detection · operationId: anomalyDetection_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/anomaly-detection")

    def anomalyDetection_post_(self, body: object) -> object:
        """POST /api/v1/anomaly-detection · operationId: anomalyDetection_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/anomaly-detection", body=body)

    def anomalyDetection_get_id(self, id: str) -> object:
        """GET /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/anomaly-detection/{id}", path_params={"id": id})

    def anomalyDetection_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/anomaly-detection/{id}", path_params={"id": id}, body=body)

    def anomalyDetection_delete_id(self, id: str) -> object:
        """DELETE /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/anomaly-detection/{id}", path_params={"id": id})

    def anomalyDetection_post_id_false_positive(self, id: str, body: object) -> object:
        """POST /api/v1/anomaly-detection/{id}/false-positive · operationId: anomalyDetection_post_id_false_positive · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/anomaly-detection/{id}/false-positive", path_params={"id": id}, body=body)

    def anomalyDetection_post_id_resolve(self, id: str, body: object) -> object:
        """POST /api/v1/anomaly-detection/{id}/resolve · operationId: anomalyDetection_post_id_resolve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/anomaly-detection/{id}/resolve", path_params={"id": id}, body=body)

    def anomalyDetection_get_high_severity(self) -> object:
        """GET /api/v1/anomaly-detection/high-severity · operationId: anomalyDetection_get_high_severity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/anomaly-detection/high-severity")

    def anomalyDetection_get_statistics(self) -> object:
        """GET /api/v1/anomaly-detection/statistics · operationId: anomalyDetection_get_statistics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/anomaly-detection/statistics")

    def apiGateway_get_(self) -> object:
        """GET /api/v1/api-gateways · operationId: apiGateway_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-gateways")

    def apiGateway_post_(self, body: object) -> object:
        """POST /api/v1/api-gateways · operationId: apiGateway_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/api-gateways", body=body)

    def apiGateway_get_id(self, id: str) -> object:
        """GET /api/v1/api-gateways/{id} · operationId: apiGateway_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-gateways/{id}", path_params={"id": id})

    def apiGateway_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/api-gateways/{id} · operationId: apiGateway_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/api-gateways/{id}", path_params={"id": id}, body=body)

    def apiGateway_delete_id(self, id: str) -> object:
        """DELETE /api/v1/api-gateways/{id} · operationId: apiGateway_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/api-gateways/{id}", path_params={"id": id})

    def apiKey_get_(self) -> object:
        """GET /api/v1/api-keys · operationId: apiKey_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-keys")

    def apiKey_post_(self, body: object) -> object:
        """POST /api/v1/api-keys · operationId: apiKey_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/api-keys", body=body)

    def apiKey_get_id(self, id: str) -> object:
        """GET /api/v1/api-keys/{id} · operationId: apiKey_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-keys/{id}", path_params={"id": id})

    def apiKey_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/api-keys/{id} · operationId: apiKey_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/api-keys/{id}", path_params={"id": id}, body=body)

    def apiKey_delete_id(self, id: str) -> object:
        """DELETE /api/v1/api-keys/{id} · operationId: apiKey_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/api-keys/{id}", path_params={"id": id})

    def apiKey_get_prefix_keyPrefix(self, keyPrefix: str) -> object:
        """GET /api/v1/api-keys/prefix/{keyPrefix} · operationId: apiKey_get_prefix_keyPrefix · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-keys/prefix/{keyPrefix}", path_params={"keyPrefix": keyPrefix})

    def apiLifecycle_get_(self) -> object:
        """GET /api/v1/api-lifecycles · operationId: apiLifecycle_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-lifecycles")

    def apiLifecycle_post_(self, body: object) -> object:
        """POST /api/v1/api-lifecycles · operationId: apiLifecycle_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/api-lifecycles", body=body)

    def apiLifecycle_get_id(self, id: str) -> object:
        """GET /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-lifecycles/{id}", path_params={"id": id})

    def apiLifecycle_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/api-lifecycles/{id}", path_params={"id": id}, body=body)

    def apiLifecycle_delete_id(self, id: str) -> object:
        """DELETE /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/api-lifecycles/{id}", path_params={"id": id})

    def apiLifecycle_get_api_apiId_version_version(self, apiId: str, version: str) -> object:
        """GET /api/v1/api-lifecycles/api/{apiId}/version/{version} · operationId: apiLifecycle_get_api_apiId_version_version · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-lifecycles/api/{apiId}/version/{version}", path_params={"apiId": apiId, "version": version})

    def apiMarketplace_get_(self) -> object:
        """GET /api/v1/api-marketplaces · operationId: apiMarketplace_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-marketplaces")

    def apiMarketplace_post_(self, body: object) -> object:
        """POST /api/v1/api-marketplaces · operationId: apiMarketplace_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/api-marketplaces", body=body)

    def apiMarketplace_get_id(self, id: str) -> object:
        """GET /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-marketplaces/{id}", path_params={"id": id})

    def apiMarketplace_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/api-marketplaces/{id}", path_params={"id": id}, body=body)

    def apiMarketplace_delete_id(self, id: str) -> object:
        """DELETE /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/api-marketplaces/{id}", path_params={"id": id})

    def apiMarketplace_get_api_apiId(self, apiId: str) -> object:
        """GET /api/v1/api-marketplaces/api/{apiId} · operationId: apiMarketplace_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-marketplaces/api/{apiId}", path_params={"apiId": apiId})

    def apiMonetization_get_(self) -> object:
        """GET /api/v1/api-monetization · operationId: apiMonetization_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-monetization")

    def apiMonetization_post_(self, body: object) -> object:
        """POST /api/v1/api-monetization · operationId: apiMonetization_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/api-monetization", body=body)

    def apiMonetization_get_id(self, id: str) -> object:
        """GET /api/v1/api-monetization/{id} · operationId: apiMonetization_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-monetization/{id}", path_params={"id": id})

    def apiMonetization_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/api-monetization/{id} · operationId: apiMonetization_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/api-monetization/{id}", path_params={"id": id}, body=body)

    def apiMonetization_delete_id(self, id: str) -> object:
        """DELETE /api/v1/api-monetization/{id} · operationId: apiMonetization_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/api-monetization/{id}", path_params={"id": id})

    def apiMonetization_get_api_apiId(self, apiId: str) -> object:
        """GET /api/v1/api-monetization/api/{apiId} · operationId: apiMonetization_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/api-monetization/api/{apiId}", path_params={"apiId": apiId})

    def appPermission_get_(self) -> object:
        """GET /api/v1/app-permissions · operationId: appPermission_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-permissions")

    def appPermission_post_(self, body: object) -> object:
        """POST /api/v1/app-permissions · operationId: appPermission_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-permissions", body=body)

    def appPermission_get_id(self, id: str) -> object:
        """GET /api/v1/app-permissions/{id} · operationId: appPermission_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-permissions/{id}", path_params={"id": id})

    def appPermission_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/app-permissions/{id} · operationId: appPermission_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/app-permissions/{id}", path_params={"id": id}, body=body)

    def appPermission_delete_id(self, id: str) -> object:
        """DELETE /api/v1/app-permissions/{id} · operationId: appPermission_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/app-permissions/{id}", path_params={"id": id})

    def appPermission_get_app_appId_permission_permission(self, appId: str, permission: str) -> object:
        """GET /api/v1/app-permissions/app/{appId}/permission/{permission} · operationId: appPermission_get_app_appId_permission_permission · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-permissions/app/{appId}/permission/{permission}", path_params={"appId": appId, "permission": permission})

    def appReview_get_(self) -> object:
        """GET /api/v1/app-reviews · operationId: appReview_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-reviews")

    def appReview_post_(self, body: object) -> object:
        """POST /api/v1/app-reviews · operationId: appReview_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-reviews", body=body)

    def appReview_get_id(self, id: str) -> object:
        """GET /api/v1/app-reviews/{id} · operationId: appReview_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-reviews/{id}", path_params={"id": id})

    def appReview_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/app-reviews/{id} · operationId: appReview_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/app-reviews/{id}", path_params={"id": id}, body=body)

    def appReview_delete_id(self, id: str) -> object:
        """DELETE /api/v1/app-reviews/{id} · operationId: appReview_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/app-reviews/{id}", path_params={"id": id})

    def appReview_get_app_appId_average_rating(self, appId: str) -> object:
        """GET /api/v1/app-reviews/app/{appId}/average-rating · operationId: appReview_get_app_appId_average_rating · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-reviews/app/{appId}/average-rating", path_params={"appId": appId})

    def appReview_get_app_appId_user_userId(self, appId: str, userId: str) -> object:
        """GET /api/v1/app-reviews/app/{appId}/user/{userId} · operationId: appReview_get_app_appId_user_userId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-reviews/app/{appId}/user/{userId}", path_params={"appId": appId, "userId": userId})

    def appStoreApp_get_(self) -> object:
        """GET /api/v1/app-store-apps · operationId: appStoreApp_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-apps")

    def appStoreApp_post_(self, body: object) -> object:
        """POST /api/v1/app-store-apps · operationId: appStoreApp_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store-apps", body=body)

    def appStoreApp_get_id(self, id: str) -> object:
        """GET /api/v1/app-store-apps/{id} · operationId: appStoreApp_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-apps/{id}", path_params={"id": id})

    def appStoreApp_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/app-store-apps/{id} · operationId: appStoreApp_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/app-store-apps/{id}", path_params={"id": id}, body=body)

    def appStoreApp_delete_id(self, id: str) -> object:
        """DELETE /api/v1/app-store-apps/{id} · operationId: appStoreApp_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/app-store-apps/{id}", path_params={"id": id})

    def appStoreApp_post_id_increment_installs(self, id: str, body: object) -> object:
        """POST /api/v1/app-store-apps/{id}/increment-installs · operationId: appStoreApp_post_id_increment_installs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store-apps/{id}/increment-installs", path_params={"id": id}, body=body)

    def appStoreApp_get_slug_slug(self, slug: str) -> object:
        """GET /api/v1/app-store-apps/slug/{slug} · operationId: appStoreApp_get_slug_slug · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-apps/slug/{slug}", path_params={"slug": slug})

    def appStoreVersion_get_(self) -> object:
        """GET /api/v1/app-store-versions · operationId: appStoreVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-versions")

    def appStoreVersion_post_(self, body: object) -> object:
        """POST /api/v1/app-store-versions · operationId: appStoreVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store-versions", body=body)

    def appStoreVersion_get_id(self, id: str) -> object:
        """GET /api/v1/app-store-versions/{id} · operationId: appStoreVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-versions/{id}", path_params={"id": id})

    def appStoreVersion_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/app-store-versions/{id} · operationId: appStoreVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/app-store-versions/{id}", path_params={"id": id}, body=body)

    def appStoreVersion_delete_id(self, id: str) -> object:
        """DELETE /api/v1/app-store-versions/{id} · operationId: appStoreVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/app-store-versions/{id}", path_params={"id": id})

    def appStoreVersion_get_app_appId_latest(self, appId: str) -> object:
        """GET /api/v1/app-store-versions/app/{appId}/latest · operationId: appStoreVersion_get_app_appId_latest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-versions/app/{appId}/latest", path_params={"appId": appId})

    def appStoreVersion_get_app_appId_version_version(self, appId: str, version: str) -> object:
        """GET /api/v1/app-store-versions/app/{appId}/version/{version} · operationId: appStoreVersion_get_app_appId_version_version · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store-versions/app/{appId}/version/{version}", path_params={"appId": appId, "version": version})

    def appStore_listApps(self) -> object:
        """GET /api/v1/app-store/apps · operationId: appStore_listApps · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/app-store/apps")

    def appStore_createApp(self, body: object) -> object:
        """POST /api/v1/app-store/apps · operationId: appStore_createApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store/apps", body=body)

    def appStore_installApp(self, id: str, body: object) -> object:
        """POST /api/v1/app-store/apps/{id}/install · operationId: appStore_installApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store/apps/{id}/install", path_params={"id": id}, body=body)

    def appStore_addReview(self, id: str, body: object) -> object:
        """POST /api/v1/app-store/apps/{id}/reviews · operationId: appStore_addReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store/apps/{id}/reviews", path_params={"id": id}, body=body)

    def appStore_createVersion(self, id: str, body: object) -> object:
        """POST /api/v1/app-store/apps/{id}/versions · operationId: appStore_createVersion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/app-store/apps/{id}/versions", path_params={"id": id}, body=body)

    def applause_getApplauseState(self, targetType: str, targetId: str) -> object:
        """GET /api/v1/applause/{targetType}/{targetId} · operationId: applause_getApplauseState · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/applause/{targetType}/{targetId}", path_params={"targetType": targetType, "targetId": targetId})

    def applause_applyApplause(self, targetType: str, targetId: str, body: object) -> object:
        """POST /api/v1/applause/{targetType}/{targetId} · operationId: applause_applyApplause · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/applause/{targetType}/{targetId}", path_params={"targetType": targetType, "targetId": targetId}, body=body)

    def applause_put_targetType_targetId_enabled(self, targetType: str, targetId: str, body: object) -> object:
        """PUT /api/v1/applause/{targetType}/{targetId}/enabled · operationId: applause_put_targetType_targetId_enabled · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/applause/{targetType}/{targetId}/enabled", path_params={"targetType": targetType, "targetId": targetId}, body=body)

    def applause_get_admin_suspicious(self) -> object:
        """GET /api/v1/applause/admin/suspicious · operationId: applause_get_admin_suspicious · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/applause/admin/suspicious")

    def applause_vendorApplauseStats(self) -> object:
        """GET /api/v1/applause/vendor/stats · operationId: applause_vendorApplauseStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/applause/vendor/stats")

    def appointment_cancel(self, id: str, body: object) -> object:
        """POST /api/v1/appointments/{id}/cancel · operationId: appointment_cancel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/appointments/{id}/cancel", path_params={"id": id}, body=body)

    def appointment_reschedule(self, id: str, body: object) -> object:
        """POST /api/v1/appointments/{id}/reschedule · operationId: appointment_reschedule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/appointments/{id}/reschedule", path_params={"id": id}, body=body)

    def appointment_book(self, productId: str, body: object) -> object:
        """POST /api/v1/appointments/{productId}/book · operationId: appointment_book · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/appointments/{productId}/book", path_params={"productId": productId}, body=body)

    def appointment_upcoming(self) -> object:
        """GET /api/v1/appointments/my/upcoming · operationId: appointment_upcoming · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/appointments/my/upcoming")

    def appointment_listVendor(self) -> object:
        """GET /api/v1/appointments/vendor · operationId: appointment_listVendor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/appointments/vendor")

    def appointment_listVendor_2(self, productId: str) -> object:
        """GET /api/v1/appointments/vendor/{productId} · operationId: appointment_listVendor_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/appointments/vendor/{productId}", path_params={"productId": productId})

    def architectureDecision_get_(self) -> object:
        """GET /api/v1/architecture-decisions · operationId: architectureDecision_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/architecture-decisions")

    def architectureDecision_post_(self, body: object) -> object:
        """POST /api/v1/architecture-decisions · operationId: architectureDecision_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/architecture-decisions", body=body)

    def architectureDecision_get_id(self, id: str) -> object:
        """GET /api/v1/architecture-decisions/{id} · operationId: architectureDecision_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/architecture-decisions/{id}", path_params={"id": id})

    def architectureDecision_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/architecture-decisions/{id} · operationId: architectureDecision_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/architecture-decisions/{id}", path_params={"id": id}, body=body)

    def architectureDecision_delete_id(self, id: str) -> object:
        """DELETE /api/v1/architecture-decisions/{id} · operationId: architectureDecision_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/architecture-decisions/{id}", path_params={"id": id})

    def assessmentResult_get_(self) -> object:
        """GET /api/v1/assessment-results · operationId: assessmentResult_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assessment-results")

    def assessmentResult_post_(self, body: object) -> object:
        """POST /api/v1/assessment-results · operationId: assessmentResult_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/assessment-results", body=body)

    def assessmentResult_get_id(self, id: str) -> object:
        """GET /api/v1/assessment-results/{id} · operationId: assessmentResult_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assessment-results/{id}", path_params={"id": id})

    def assessmentResult_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/assessment-results/{id} · operationId: assessmentResult_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/assessment-results/{id}", path_params={"id": id}, body=body)

    def assessmentResult_delete_id(self, id: str) -> object:
        """DELETE /api/v1/assessment-results/{id} · operationId: assessmentResult_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/assessment-results/{id}", path_params={"id": id})

    def assessmentResult_get_assessment_assessmentId_user_userId(self, assessmentId: str, userId: str) -> object:
        """GET /api/v1/assessment-results/assessment/{assessmentId}/user/{userId} · operationId: assessmentResult_get_assessment_assessmentId_user_userId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assessment-results/assessment/{assessmentId}/user/{userId}", path_params={"assessmentId": assessmentId, "userId": userId})

    def assessment_get_(self) -> object:
        """GET /api/v1/assessments · operationId: assessment_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assessments")

    def assessment_post_(self, body: object) -> object:
        """POST /api/v1/assessments · operationId: assessment_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/assessments", body=body)

    def assessment_get_id(self, id: str) -> object:
        """GET /api/v1/assessments/{id} · operationId: assessment_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assessments/{id}", path_params={"id": id})

    def assessment_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/assessments/{id} · operationId: assessment_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/assessments/{id}", path_params={"id": id}, body=body)

    def assessment_delete_id(self, id: str) -> object:
        """DELETE /api/v1/assessments/{id} · operationId: assessment_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/assessments/{id}", path_params={"id": id})

    def assetAssignment_get_(self) -> object:
        """GET /api/v1/asset-assignments · operationId: assetAssignment_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-assignments")

    def assetAssignment_post_(self, body: object) -> object:
        """POST /api/v1/asset-assignments · operationId: assetAssignment_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-assignments", body=body)

    def assetAssignment_get_id(self, id: str) -> object:
        """GET /api/v1/asset-assignments/{id} · operationId: assetAssignment_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-assignments/{id}", path_params={"id": id})

    def assetAssignment_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/asset-assignments/{id} · operationId: assetAssignment_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/asset-assignments/{id}", path_params={"id": id}, body=body)

    def assetAssignment_delete_id(self, id: str) -> object:
        """DELETE /api/v1/asset-assignments/{id} · operationId: assetAssignment_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/asset-assignments/{id}", path_params={"id": id})

    def assetAssignment_post_id_return(self, id: str, body: object) -> object:
        """POST /api/v1/asset-assignments/{id}/return · operationId: assetAssignment_post_id_return · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-assignments/{id}/return", path_params={"id": id}, body=body)

    def assetAssignment_get_asset_assetId_current(self, assetId: str) -> object:
        """GET /api/v1/asset-assignments/asset/{assetId}/current · operationId: assetAssignment_get_asset_assetId_current · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-assignments/asset/{assetId}/current", path_params={"assetId": assetId})

    def assetAudit_get_(self) -> object:
        """GET /api/v1/asset-audits · operationId: assetAudit_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-audits")

    def assetAudit_post_(self, body: object) -> object:
        """POST /api/v1/asset-audits · operationId: assetAudit_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-audits", body=body)

    def assetAudit_get_id(self, id: str) -> object:
        """GET /api/v1/asset-audits/{id} · operationId: assetAudit_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-audits/{id}", path_params={"id": id})

    def assetAudit_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/asset-audits/{id} · operationId: assetAudit_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/asset-audits/{id}", path_params={"id": id}, body=body)

    def assetAudit_delete_id(self, id: str) -> object:
        """DELETE /api/v1/asset-audits/{id} · operationId: assetAudit_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/asset-audits/{id}", path_params={"id": id})

    def assetAudit_post_id_close(self, id: str, body: object) -> object:
        """POST /api/v1/asset-audits/{id}/close · operationId: assetAudit_post_id_close · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-audits/{id}/close", path_params={"id": id}, body=body)

    def assetAudit_get_asset_assetId_latest(self, assetId: str) -> object:
        """GET /api/v1/asset-audits/asset/{assetId}/latest · operationId: assetAudit_get_asset_assetId_latest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-audits/asset/{assetId}/latest", path_params={"assetId": assetId})

    def assetDepreciation_get_(self) -> object:
        """GET /api/v1/asset-depreciation · operationId: assetDepreciation_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-depreciation")

    def assetDepreciation_post_(self, body: object) -> object:
        """POST /api/v1/asset-depreciation · operationId: assetDepreciation_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-depreciation", body=body)

    def assetDepreciation_get_id(self, id: str) -> object:
        """GET /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-depreciation/{id}", path_params={"id": id})

    def assetDepreciation_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/asset-depreciation/{id}", path_params={"id": id}, body=body)

    def assetDepreciation_delete_id(self, id: str) -> object:
        """DELETE /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/asset-depreciation/{id}", path_params={"id": id})

    def assetDepreciation_get_asset_assetId_history(self, assetId: str) -> object:
        """GET /api/v1/asset-depreciation/asset/{assetId}/history · operationId: assetDepreciation_get_asset_assetId_history · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-depreciation/asset/{assetId}/history", path_params={"assetId": assetId})

    def assetDepreciation_get_asset_assetId_period_period(self, assetId: str, period: str) -> object:
        """GET /api/v1/asset-depreciation/asset/{assetId}/period/{period} · operationId: assetDepreciation_get_asset_assetId_period_period · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-depreciation/asset/{assetId}/period/{period}", path_params={"assetId": assetId, "period": period})

    def assetDepreciation_get_asset_assetId_total(self, assetId: str) -> object:
        """GET /api/v1/asset-depreciation/asset/{assetId}/total · operationId: assetDepreciation_get_asset_assetId_total · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-depreciation/asset/{assetId}/total", path_params={"assetId": assetId})

    def assetMaintenance_get_(self) -> object:
        """GET /api/v1/asset-maintenance · operationId: assetMaintenance_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-maintenance")

    def assetMaintenance_post_(self, body: object) -> object:
        """POST /api/v1/asset-maintenance · operationId: assetMaintenance_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-maintenance", body=body)

    def assetMaintenance_get_id(self, id: str) -> object:
        """GET /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-maintenance/{id}", path_params={"id": id})

    def assetMaintenance_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/asset-maintenance/{id}", path_params={"id": id}, body=body)

    def assetMaintenance_delete_id(self, id: str) -> object:
        """DELETE /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/asset-maintenance/{id}", path_params={"id": id})

    def assetMaintenance_post_id_complete(self, id: str, body: object) -> object:
        """POST /api/v1/asset-maintenance/{id}/complete · operationId: assetMaintenance_post_id_complete · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-maintenance/{id}/complete", path_params={"id": id}, body=body)

    def assetMaintenance_post_id_start(self, id: str, body: object) -> object:
        """POST /api/v1/asset-maintenance/{id}/start · operationId: assetMaintenance_post_id_start · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/asset-maintenance/{id}/start", path_params={"id": id}, body=body)

    def assetMaintenance_get_overdue(self) -> object:
        """GET /api/v1/asset-maintenance/overdue · operationId: assetMaintenance_get_overdue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-maintenance/overdue")

    def assetMaintenance_get_upcoming(self) -> object:
        """GET /api/v1/asset-maintenance/upcoming · operationId: assetMaintenance_get_upcoming · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/asset-maintenance/upcoming")

    def asset_get_(self) -> object:
        """GET /api/v1/assets · operationId: asset_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assets")

    def asset_post_(self, body: object) -> object:
        """POST /api/v1/assets · operationId: asset_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/assets", body=body)

    def asset_get_id(self, id: str) -> object:
        """GET /api/v1/assets/{id} · operationId: asset_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/assets/{id}", path_params={"id": id})

    def asset_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/assets/{id} · operationId: asset_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/assets/{id}", path_params={"id": id}, body=body)

    def asset_delete_id(self, id: str) -> object:
        """DELETE /api/v1/assets/{id} · operationId: asset_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/assets/{id}", path_params={"id": id})

    def attackPrediction_get_(self) -> object:
        """GET /api/v1/attack-predictions · operationId: attackPrediction_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/attack-predictions")

    def attackPrediction_post_(self, body: object) -> object:
        """POST /api/v1/attack-predictions · operationId: attackPrediction_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/attack-predictions", body=body)

    def attackPrediction_get_id(self, id: str) -> object:
        """GET /api/v1/attack-predictions/{id} · operationId: attackPrediction_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/attack-predictions/{id}", path_params={"id": id})

    def attackPrediction_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/attack-predictions/{id} · operationId: attackPrediction_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/attack-predictions/{id}", path_params={"id": id}, body=body)

    def attackPrediction_delete_id(self, id: str) -> object:
        """DELETE /api/v1/attack-predictions/{id} · operationId: attackPrediction_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/attack-predictions/{id}", path_params={"id": id})

    def attackPrediction_post_id_dismiss(self, id: str, body: object) -> object:
        """POST /api/v1/attack-predictions/{id}/dismiss · operationId: attackPrediction_post_id_dismiss · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/attack-predictions/{id}/dismiss", path_params={"id": id}, body=body)

    def attackPrediction_post_id_mitigate(self, id: str, body: object) -> object:
        """POST /api/v1/attack-predictions/{id}/mitigate · operationId: attackPrediction_post_id_mitigate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/attack-predictions/{id}/mitigate", path_params={"id": id}, body=body)

    def attackPrediction_get_high_risk(self) -> object:
        """GET /api/v1/attack-predictions/high-risk · operationId: attackPrediction_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/attack-predictions/high-risk")

    def attackPrediction_get_target_targetEntityType_targetEntityId(self, targetEntityType: str, targetEntityId: str) -> object:
        """GET /api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId} · operationId: attackPrediction_get_target_targetEntityType_targetEntityId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId}", path_params={"targetEntityType": targetEntityType, "targetEntityId": targetEntityId})

    def auction_listAuctions(self) -> object:
        """GET /api/v1/auctions · operationId: auction_listAuctions · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auctions")

    def auction_createAuction(self, body: object) -> object:
        """POST /api/v1/auctions · operationId: auction_createAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions", body=body)

    def auction_getAuction(self, id: str) -> object:
        """GET /api/v1/auctions/{id} · operationId: auction_getAuction · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auctions/{id}", path_params={"id": id})

    def auction_updateAuction(self, id: str, body: object) -> object:
        """PATCH /api/v1/auctions/{id} · operationId: auction_updateAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/auctions/{id}", path_params={"id": id}, body=body)

    def auction_acceptFallbackOffer(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/accept-fallback · operationId: auction_acceptFallbackOffer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/accept-fallback", path_params={"id": id}, body=body)

    def auction_listAuctionBids(self, id: str) -> object:
        """GET /api/v1/auctions/{id}/bids · operationId: auction_listAuctionBids · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auctions/{id}/bids", path_params={"id": id})

    def auction_placeBid(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/bids · operationId: auction_placeBid · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/bids", path_params={"id": id}, body=body)

    def auction_buyNow(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/buy-now · operationId: auction_buyNow · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/buy-now", path_params={"id": id}, body=body)

    def auction_cancelAuction(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/cancel · operationId: auction_cancelAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/cancel", path_params={"id": id}, body=body)

    def auction_finalizeWinnerPurchase(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/pay · operationId: auction_finalizeWinnerPurchase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/pay", path_params={"id": id}, body=body)

    def auction_publishAuction(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/publish · operationId: auction_publishAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/publish", path_params={"id": id}, body=body)

    def auction_vendorBidHistory(self, id: str) -> object:
        """GET /api/v1/auctions/{id}/vendor-bids · operationId: auction_vendorBidHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/auctions/{id}/vendor-bids", path_params={"id": id})

    def auction_watchAuction(self, id: str, body: object) -> object:
        """POST /api/v1/auctions/{id}/watch · operationId: auction_watchAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auctions/{id}/watch", path_params={"id": id}, body=body)

    def auction_unwatchAuction(self, id: str) -> object:
        """DELETE /api/v1/auctions/{id}/watch · operationId: auction_unwatchAuction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/auctions/{id}/watch", path_params={"id": id})

    def auction_listMyAuctions(self) -> object:
        """GET /api/v1/auctions/me/auctions · operationId: auction_listMyAuctions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/auctions/me/auctions")

    def auction_listMyBids(self) -> object:
        """GET /api/v1/auctions/me/bids · operationId: auction_listMyBids · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/auctions/me/bids")

    def auction_getAuctionForProduct(self, productId: str) -> object:
        """GET /api/v1/auctions/product/{productId} · operationId: auction_getAuctionForProduct · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auctions/product/{productId}", path_params={"productId": productId})

    def auditLog_get_(self) -> object:
        """GET /api/v1/audit-logs · operationId: auditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs")

    def auditLog_post_(self, body: object) -> object:
        """POST /api/v1/audit-logs · operationId: auditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/audit-logs", body=body)

    def auditLog_get_id(self, id: str) -> object:
        """GET /api/v1/audit-logs/{id} · operationId: auditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs/{id}", path_params={"id": id})

    def auditLog_get_entity_entityType_entityId(self, entityType: str, entityId: str) -> object:
        """GET /api/v1/audit-logs/entity/{entityType}/{entityId} · operationId: auditLog_get_entity_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs/entity/{entityType}/{entityId}", path_params={"entityType": entityType, "entityId": entityId})

    def auditLog_get_recent(self) -> object:
        """GET /api/v1/audit-logs/recent · operationId: auditLog_get_recent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs/recent")

    def auditLog_get_summary_action(self) -> object:
        """GET /api/v1/audit-logs/summary/action · operationId: auditLog_get_summary_action · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs/summary/action")

    def auditLog_get_summary_entity(self) -> object:
        """GET /api/v1/audit-logs/summary/entity · operationId: auditLog_get_summary_entity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs/summary/entity")

    def auditLog_get_user_userId(self, userId: str) -> object:
        """GET /api/v1/audit-logs/user/{userId} · operationId: auditLog_get_user_userId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/audit-logs/user/{userId}", path_params={"userId": userId})

    def auth_loginWithTwoFactor(self, body: object) -> object:
        """POST /api/v1/auth/2fa/verify · operationId: auth_loginWithTwoFactor · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/2fa/verify", body=body)

    def auth_requestPasswordReset(self, body: object) -> object:
        """POST /api/v1/auth/forgot-password · operationId: auth_requestPasswordReset · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/forgot-password", body=body)

    def auth_login(self, body: object) -> object:
        """POST /api/v1/auth/login · operationId: auth_login · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/login", body=body)

    def auth_logout(self, body: object) -> object:
        """POST /api/v1/auth/logout · operationId: auth_logout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auth/logout", body=body)

    def auth_oauthCallback(self, provider: str) -> object:
        """GET /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auth/oauth/{provider}/callback", path_params={"provider": provider})

    def auth_oauthCallback_2(self, provider: str, body: object) -> object:
        """POST /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/oauth/{provider}/callback", path_params={"provider": provider}, body=body)

    def auth_startOauthLink(self, provider: str, body: object) -> object:
        """POST /api/v1/auth/oauth/{provider}/link/start · operationId: auth_startOauthLink · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auth/oauth/{provider}/link/start", path_params={"provider": provider}, body=body)

    def auth_startOauth(self, provider: str) -> object:
        """GET /api/v1/auth/oauth/{provider}/start · operationId: auth_startOauth · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auth/oauth/{provider}/start", path_params={"provider": provider})

    def auth_exchangeOauthCode(self, body: object) -> object:
        """POST /api/v1/auth/oauth/exchange · operationId: auth_exchangeOauthCode · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/oauth/exchange", body=body)

    def auth_publicProviderConfig(self) -> object:
        """GET /api/v1/auth/providers · operationId: auth_publicProviderConfig · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/auth/providers")

    def auth_refreshToken(self, body: object) -> object:
        """POST /api/v1/auth/refresh-token · operationId: auth_refreshToken · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/refresh-token", body=body)

    def auth_register(self, body: object) -> object:
        """POST /api/v1/auth/register · operationId: auth_register · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/register", body=body)

    def auth_resetPassword(self, body: object) -> object:
        """POST /api/v1/auth/reset-password · operationId: auth_resetPassword · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/reset-password", body=body)

    def auth_verifyEmail(self, body: object) -> object:
        """POST /api/v1/auth/verify-email · operationId: auth_verifyEmail · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/auth/verify-email", body=body)

    def auth_changeVerificationEmail(self, body: object) -> object:
        """POST /api/v1/auth/verify-email/change-email · operationId: auth_changeVerificationEmail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auth/verify-email/change-email", body=body)

    def auth_resendVerification(self, body: object) -> object:
        """POST /api/v1/auth/verify-email/resend · operationId: auth_resendVerification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/auth/verify-email/resend", body=body)

    def automotive_get_documents(self) -> object:
        """GET /api/v1/automotive/documents · operationId: automotive_get_documents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/documents")

    def automotive_post_documents(self, body: object) -> object:
        """POST /api/v1/automotive/documents · operationId: automotive_post_documents · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/documents", body=body)

    def automotive_get_documents_id_download(self, id: str) -> object:
        """GET /api/v1/automotive/documents/{id}/download · operationId: automotive_get_documents_id_download · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/documents/{id}/download", path_params={"id": id})

    def automotive_get_home(self) -> object:
        """GET /api/v1/automotive/home · operationId: automotive_get_home · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/automotive/home")

    def automotive_patch_inquiries_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/automotive/inquiries/{id} · operationId: automotive_patch_inquiries_id · public endpoint (no bearer token required)"""
        return self._client.request("PATCH", "/api/v1/automotive/inquiries/{id}", path_params={"id": id}, body=body)

    def automotive_get_me_inquiries(self) -> object:
        """GET /api/v1/automotive/me/inquiries · operationId: automotive_get_me_inquiries · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/me/inquiries")

    def automotive_get_me_orders(self) -> object:
        """GET /api/v1/automotive/me/orders · operationId: automotive_get_me_orders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/me/orders")

    def automotive_post_orders_id_action(self, id: str, action: str, body: object) -> object:
        """POST /api/v1/automotive/orders/{id}/{action} · operationId: automotive_post_orders_id_action · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/orders/{id}/{action}", path_params={"id": id, "action": action}, body=body)

    def automotive_post_orders_id_review(self, id: str, body: object) -> object:
        """POST /api/v1/automotive/orders/{id}/review · operationId: automotive_post_orders_id_review · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/orders/{id}/review", path_params={"id": id}, body=body)

    def automotive_get_seller(self) -> object:
        """GET /api/v1/automotive/seller · operationId: automotive_get_seller · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/seller")

    def automotive_put_seller(self, body: object) -> object:
        """PUT /api/v1/automotive/seller · operationId: automotive_put_seller · public endpoint (no bearer token required)"""
        return self._client.request("PUT", "/api/v1/automotive/seller", body=body)

    def automotive_get_seller_inquiries(self) -> object:
        """GET /api/v1/automotive/seller/inquiries · operationId: automotive_get_seller_inquiries · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/seller/inquiries")

    def automotive_get_seller_orders(self) -> object:
        """GET /api/v1/automotive/seller/orders · operationId: automotive_get_seller_orders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/seller/orders")

    def automotive_post_seller_photos(self, body: object) -> object:
        """POST /api/v1/automotive/seller/photos · operationId: automotive_post_seller_photos · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/seller/photos", body=body)

    def automotive_get_seller_vehicles(self) -> object:
        """GET /api/v1/automotive/seller/vehicles · operationId: automotive_get_seller_vehicles · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/automotive/seller/vehicles")

    def automotive_post_seller_vehicles(self, body: object) -> object:
        """POST /api/v1/automotive/seller/vehicles · operationId: automotive_post_seller_vehicles · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/seller/vehicles", body=body)

    def automotive_put_seller_vehicles_id(self, id: str, body: object) -> object:
        """PUT /api/v1/automotive/seller/vehicles/{id} · operationId: automotive_put_seller_vehicles_id · public endpoint (no bearer token required)"""
        return self._client.request("PUT", "/api/v1/automotive/seller/vehicles/{id}", path_params={"id": id}, body=body)

    def automotive_post_seller_vehicles_id_action(self, id: str, action: str, body: object) -> object:
        """POST /api/v1/automotive/seller/vehicles/{id}/{action} · operationId: automotive_post_seller_vehicles_id_action · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/seller/vehicles/{id}/{action}", path_params={"id": id, "action": action}, body=body)

    def automotive_get_vehicles(self) -> object:
        """GET /api/v1/automotive/vehicles · operationId: automotive_get_vehicles · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/automotive/vehicles")

    def automotive_post_vehicles_id_inquiries(self, id: str, body: object) -> object:
        """POST /api/v1/automotive/vehicles/{id}/inquiries · operationId: automotive_post_vehicles_id_inquiries · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/vehicles/{id}/inquiries", path_params={"id": id}, body=body)

    def automotive_post_vehicles_id_orders(self, id: str, body: object) -> object:
        """POST /api/v1/automotive/vehicles/{id}/orders · operationId: automotive_post_vehicles_id_orders · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/vehicles/{id}/orders", path_params={"id": id}, body=body)

    def automotive_post_vehicles_id_report(self, id: str, body: object) -> object:
        """POST /api/v1/automotive/vehicles/{id}/report · operationId: automotive_post_vehicles_id_report · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/automotive/vehicles/{id}/report", path_params={"id": id}, body=body)

    def automotive_get_vehicles_slug(self, slug: str) -> object:
        """GET /api/v1/automotive/vehicles/{slug} · operationId: automotive_get_vehicles_slug · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/automotive/vehicles/{slug}", path_params={"slug": slug})

    def b2bAccount_get_(self) -> object:
        """GET /api/v1/b2b-accounts · operationId: b2bAccount_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-accounts")

    def b2bAccount_post_(self, body: object) -> object:
        """POST /api/v1/b2b-accounts · operationId: b2bAccount_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-accounts", body=body)

    def b2bAccount_get_id(self, id: str) -> object:
        """GET /api/v1/b2b-accounts/{id} · operationId: b2bAccount_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-accounts/{id}", path_params={"id": id})

    def b2bAccount_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/b2b-accounts/{id} · operationId: b2bAccount_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/b2b-accounts/{id}", path_params={"id": id}, body=body)

    def b2bAccount_delete_id(self, id: str) -> object:
        """DELETE /api/v1/b2b-accounts/{id} · operationId: b2bAccount_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/b2b-accounts/{id}", path_params={"id": id})

    def b2bAccount_post_id_approve(self, id: str, body: object) -> object:
        """POST /api/v1/b2b-accounts/{id}/approve · operationId: b2bAccount_post_id_approve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-accounts/{id}/approve", path_params={"id": id}, body=body)

    def b2bAccount_patch_id_credit_limit(self, id: str, body: object) -> object:
        """PATCH /api/v1/b2b-accounts/{id}/credit-limit · operationId: b2bAccount_patch_id_credit_limit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/b2b-accounts/{id}/credit-limit", path_params={"id": id}, body=body)

    def b2bAccount_post_id_suspend(self, id: str, body: object) -> object:
        """POST /api/v1/b2b-accounts/{id}/suspend · operationId: b2bAccount_post_id_suspend · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-accounts/{id}/suspend", path_params={"id": id}, body=body)

    def b2bAccount_get_owner_ownerId(self, ownerId: str) -> object:
        """GET /api/v1/b2b-accounts/owner/{ownerId} · operationId: b2bAccount_get_owner_ownerId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-accounts/owner/{ownerId}", path_params={"ownerId": ownerId})

    def b2bAccount_get_reg_number_regNumber(self, regNumber: str) -> object:
        """GET /api/v1/b2b-accounts/reg-number/{regNumber} · operationId: b2bAccount_get_reg_number_regNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-accounts/reg-number/{regNumber}", path_params={"regNumber": regNumber})

    def b2bQuote_get_(self) -> object:
        """GET /api/v1/b2b-quotes · operationId: b2bQuote_get_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes")

    def b2bQuote_post_(self, body: object) -> object:
        """POST /api/v1/b2b-quotes · operationId: b2bQuote_post_ · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-quotes", body=body)

    def b2bQuote_get_id(self, id: str) -> object:
        """GET /api/v1/b2b-quotes/{id} · operationId: b2bQuote_get_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes/{id}", path_params={"id": id})

    def b2bQuote_patch_id(self, id: str, body: object) -> object:
        """PATCH /api/v1/b2b-quotes/{id} · operationId: b2bQuote_patch_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/b2b-quotes/{id}", path_params={"id": id}, body=body)

    def b2bQuote_delete_id(self, id: str) -> object:
        """DELETE /api/v1/b2b-quotes/{id} · operationId: b2bQuote_delete_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/b2b-quotes/{id}", path_params={"id": id})

    def b2bQuote_post_id_accept(self, id: str, body: object) -> object:
        """POST /api/v1/b2b-quotes/{id}/accept · operationId: b2bQuote_post_id_accept · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-quotes/{id}/accept", path_params={"id": id}, body=body)

    def b2bQuote_post_id_reject(self, id: str, body: object) -> object:
        """POST /api/v1/b2b-quotes/{id}/reject · operationId: b2bQuote_post_id_reject · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-quotes/{id}/reject", path_params={"id": id}, body=body)

    def b2bQuote_post_id_send(self, id: str, body: object) -> object:
        """POST /api/v1/b2b-quotes/{id}/send · operationId: b2bQuote_post_id_send · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b-quotes/{id}/send", path_params={"id": id}, body=body)

    def b2bQuote_get_account_accountId(self, accountId: str) -> object:
        """GET /api/v1/b2b-quotes/account/{accountId} · operationId: b2bQuote_get_account_accountId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes/account/{accountId}", path_params={"accountId": accountId})

    def b2bQuote_get_expired(self) -> object:
        """GET /api/v1/b2b-quotes/expired · operationId: b2bQuote_get_expired · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes/expired")

    def b2bQuote_get_needing_follow_up(self) -> object:
        """GET /api/v1/b2b-quotes/needing-follow-up · operationId: b2bQuote_get_needing_follow_up · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes/needing-follow-up")

    def b2bQuote_get_number_quoteNumber(self, quoteNumber: str) -> object:
        """GET /api/v1/b2b-quotes/number/{quoteNumber} · operationId: b2bQuote_get_number_quoteNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes/number/{quoteNumber}", path_params={"quoteNumber": quoteNumber})

    def b2bQuote_get_vendor_vendorId(self, vendorId: str) -> object:
        """GET /api/v1/b2b-quotes/vendor/{vendorId} · operationId: b2bQuote_get_vendor_vendorId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b-quotes/vendor/{vendorId}", path_params={"vendorId": vendorId})

    def b2b_listAccts(self) -> object:
        """GET /api/v1/b2b/accounts · operationId: b2b_listAccts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b/accounts")

    def b2b_createAcct(self, body: object) -> object:
        """POST /api/v1/b2b/accounts · operationId: b2b_createAcct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b/accounts", body=body)

    def b2b_createPO(self, accountId: str, body: object) -> object:
        """POST /api/v1/b2b/accounts/{accountId}/purchase-orders · operationId: b2b_createPO · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b/accounts/{accountId}/purchase-orders", path_params={"accountId": accountId}, body=body)

    def b2b_approveAcct(self, id: str, body: object) -> object:
        """PUT /api/v1/b2b/accounts/{id}/approve · operationId: b2b_approveAcct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/b2b/accounts/{id}/approve", path_params={"id": id}, body=body)

    def b2b_listPOs(self) -> object:
        """GET /api/v1/b2b/purchase-orders · operationId: b2b_listPOs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b/purchase-orders")

    def b2b_updatePO(self, id: str, body: object) -> object:
        """PUT /api/v1/b2b/purchase-orders/{id} · operationId: b2b_updatePO · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/b2b/purchase-orders/{id}", path_params={"id": id}, body=body)

    def b2b_listTeams(self) -> object:
        """GET /api/v1/b2b/teams · operationId: b2b_listTeams · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/b2b/teams")

    def b2b_createTeam(self, body: object) -> object:
        """POST /api/v1/b2b/teams · operationId: b2b_createTeam · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/b2b/teams", body=body)

    def backupRecovery_createDrPlan(self, body: object) -> object:
        """POST /api/v1/backup/dr-plans · operationId: backupRecovery_createDrPlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/backup/dr-plans", body=body)

    def backupRecovery_failover(self, body: object) -> object:
        """POST /api/v1/backup/failover · operationId: backupRecovery_failover · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/backup/failover", body=body)

    def backupRecovery_listHa(self) -> object:
        """GET /api/v1/backup/ha-status · operationId: backupRecovery_listHa · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/backup/ha-status")

    def backupRecovery_listBackups(self) -> object:
        """GET /api/v1/backup/records · operationId: backupRecovery_listBackups · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/backup/records")

    def backupRecovery_createBackup(self, body: object) -> object:
        """POST /api/v1/backup/records · operationId: backupRecovery_createBackup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/backup/records", body=body)

    def backupRecovery_testRestore(self, id: str, body: object) -> object:
        """POST /api/v1/backup/records/{id}/test-restore · operationId: backupRecovery_testRestore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/backup/records/{id}/test-restore", path_params={"id": id}, body=body)

    def barcodeStudio_getPolicy(self) -> object:
        """GET /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_getPolicy · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/barcode-studio/admin/policy")

    def barcodeStudio_putPolicy(self, body: object) -> object:
        """PUT /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_putPolicy · public endpoint (no bearer token required)"""
        return self._client.request("PUT", "/api/v1/barcode-studio/admin/policy", body=body)

    def barcodeStudio_generateBarcodeHandler(self, body: object) -> object:
        """POST /api/v1/barcode-studio/barcodes/generate · operationId: barcodeStudio_generateBarcodeHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/barcodes/generate", body=body)

    def barcodeStudio_validateBarcode(self, body: object) -> object:
        """POST /api/v1/barcode-studio/barcodes/validate · operationId: barcodeStudio_validateBarcode · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/barcodes/validate", body=body)

    def barcodeStudio_listBulkJobsHandler(self) -> object:
        """GET /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_listBulkJobsHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/bulk/jobs")

    def barcodeStudio_createBulkJob(self, body: object) -> object:
        """POST /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_createBulkJob · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/bulk/jobs", body=body)

    def barcodeStudio_getBulkJobHandler(self, id: str) -> object:
        """GET /api/v1/barcode-studio/bulk/jobs/{id} · operationId: barcodeStudio_getBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/bulk/jobs/{id}", path_params={"id": id})

    def barcodeStudio_processBulkJobHandler(self, id: str, body: object) -> object:
        """POST /api/v1/barcode-studio/bulk/jobs/{id}/process · operationId: barcodeStudio_processBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/bulk/jobs/{id}/process", path_params={"id": id}, body=body)

    def barcodeStudio_bulkPreview(self, body: object) -> object:
        """POST /api/v1/barcode-studio/bulk/preview · operationId: barcodeStudio_bulkPreview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/bulk/preview", body=body)

    def barcodeStudio_renderBusinessCard(self, body: object) -> object:
        """POST /api/v1/barcode-studio/business-cards/render · operationId: barcodeStudio_renderBusinessCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/business-cards/render", body=body)

    def barcodeStudio_history(self) -> object:
        """GET /api/v1/barcode-studio/history · operationId: barcodeStudio_history · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/history")

    def barcodeStudio_renderLabel(self, body: object) -> object:
        """POST /api/v1/barcode-studio/labels/render · operationId: barcodeStudio_renderLabel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/labels/render", body=body)

    def barcodeStudio_studioProfile(self) -> object:
        """GET /api/v1/barcode-studio/profile · operationId: barcodeStudio_studioProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/profile")

    def barcodeStudio_generateQrHandler(self, body: object) -> object:
        """POST /api/v1/barcode-studio/qr/generate · operationId: barcodeStudio_generateQrHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/qr/generate", body=body)

    def barcodeStudio_createShippingLabel(self, body: object) -> object:
        """POST /api/v1/barcode-studio/shipping/label · operationId: barcodeStudio_createShippingLabel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/shipping/label", body=body)

    def barcodeStudio_shippingOrders(self) -> object:
        """GET /api/v1/barcode-studio/shipping/orders · operationId: barcodeStudio_shippingOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/shipping/orders")

    def barcodeStudio_symbologies(self) -> object:
        """GET /api/v1/barcode-studio/symbologies · operationId: barcodeStudio_symbologies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/symbologies")

    def barcodeStudio_templates(self) -> object:
        """GET /api/v1/barcode-studio/templates · operationId: barcodeStudio_templates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/barcode-studio/templates")

    def barcodeStudio_createTemplate(self, body: object) -> object:
        """POST /api/v1/barcode-studio/templates · operationId: barcodeStudio_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/barcode-studio/templates", body=body)

    def barcodeStudio_deleteTemplateHandler(self, id: str) -> object:
        """DELETE /api/v1/barcode-studio/templates/{id} · operationId: barcodeStudio_deleteTemplateHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/barcode-studio/templates/{id}", path_params={"id": id})

    def biReporting_executiveSummary(self) -> object:
        """GET /api/v1/bi/executive-summary · operationId: biReporting_executiveSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/bi/executive-summary")

    def biReporting_marketplaceHealth(self, body: object) -> object:
        """POST /api/v1/bi/marketplace-health · operationId: biReporting_marketplaceHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/bi/marketplace-health", body=body)

    def biReporting_listReports(self) -> object:
        """GET /api/v1/bi/reports · operationId: biReporting_listReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/bi/reports")

    def biReporting_createReport(self, body: object) -> object:
        """POST /api/v1/bi/reports · operationId: biReporting_createReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/bi/reports", body=body)

    def biReporting_revenueForecast(self) -> object:
        """GET /api/v1/bi/revenue-forecast · operationId: biReporting_revenueForecast · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/bi/revenue-forecast")

    def biReporting_scheduledReports(self) -> object:
        """GET /api/v1/bi/scheduled · operationId: biReporting_scheduledReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/bi/scheduled")

    def biReporting_createScheduled(self, body: object) -> object:
        """POST /api/v1/bi/scheduled · operationId: biReporting_createScheduled · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/bi/scheduled", body=body)

    def blog_uploadCoverImage(self, body: object) -> object:
        """POST /api/v1/blog/admin/media · operationId: blog_uploadCoverImage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/blog/admin/media", body=body)

    def blog_adminListPosts(self) -> object:
        """GET /api/v1/blog/admin/posts · operationId: blog_adminListPosts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/blog/admin/posts")

    def blog_adminGetPost(self, slug: str) -> object:
        """GET /api/v1/blog/admin/posts/{slug} · operationId: blog_adminGetPost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/blog/admin/posts/{slug}", path_params={"slug": slug})

    def blog_listCategories(self) -> object:
        """GET /api/v1/blog/categories · operationId: blog_listCategories · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/blog/categories")

    def blog_createCategory(self, body: object) -> object:
        """POST /api/v1/blog/categories · operationId: blog_createCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/blog/categories", body=body)

    def blog_listPosts(self) -> object:
        """GET /api/v1/blog/posts · operationId: blog_listPosts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/blog/posts")

    def blog_createPost(self, body: object) -> object:
        """POST /api/v1/blog/posts · operationId: blog_createPost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/blog/posts", body=body)

    def blog_getPost(self, slug: str) -> object:
        """GET /api/v1/blog/posts/{slug} · operationId: blog_getPost · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/blog/posts/{slug}", path_params={"slug": slug})

    def blog_updatePost(self, slug: str, body: object) -> object:
        """PUT /api/v1/blog/posts/{slug} · operationId: blog_updatePost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/blog/posts/{slug}", path_params={"slug": slug}, body=body)

    def visualBuilder_vendorCatalog(self) -> object:
        """GET /api/v1/builder/catalog · operationId: visualBuilder_vendorCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/catalog")

    def visualBuilder_renderChrome(self) -> object:
        """GET /api/v1/builder/chrome · operationId: visualBuilder_renderChrome · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/chrome")

    def visualBuilder_listComponents(self) -> object:
        """GET /api/v1/builder/components · operationId: visualBuilder_listComponents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/components")

    def visualBuilder_saveComponent(self, body: object) -> object:
        """PUT /api/v1/builder/components · operationId: visualBuilder_saveComponent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/builder/components", body=body)

    def visualBuilder_deleteComponent(self, id: str) -> object:
        """DELETE /api/v1/builder/components/{id} · operationId: visualBuilder_deleteComponent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/builder/components/{id}", path_params={"id": id})

    def visualBuilder_listDocuments(self) -> object:
        """GET /api/v1/builder/documents · operationId: visualBuilder_listDocuments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/documents")

    def visualBuilder_createDocument(self, body: object) -> object:
        """POST /api/v1/builder/documents · operationId: visualBuilder_createDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/documents", body=body)

    def visualBuilder_getDocument(self, id: str) -> object:
        """GET /api/v1/builder/documents/{id} · operationId: visualBuilder_getDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/documents/{id}", path_params={"id": id})

    def visualBuilder_saveDraft(self, id: str, body: object) -> object:
        """PUT /api/v1/builder/documents/{id} · operationId: visualBuilder_saveDraft · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/builder/documents/{id}", path_params={"id": id}, body=body)

    def visualBuilder_deleteDocument(self, id: str) -> object:
        """DELETE /api/v1/builder/documents/{id} · operationId: visualBuilder_deleteDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/builder/documents/{id}", path_params={"id": id})

    def visualBuilder_exportDocument(self, id: str) -> object:
        """GET /api/v1/builder/documents/{id}/export · operationId: visualBuilder_exportDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/documents/{id}/export", path_params={"id": id})

    def visualBuilder_previewDocument(self, id: str) -> object:
        """GET /api/v1/builder/documents/{id}/preview · operationId: visualBuilder_previewDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/documents/{id}/preview", path_params={"id": id})

    def visualBuilder_publishDocument(self, id: str, body: object) -> object:
        """POST /api/v1/builder/documents/{id}/publish · operationId: visualBuilder_publishDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/documents/{id}/publish", path_params={"id": id}, body=body)

    def visualBuilder_unpublishDocument(self, id: str, body: object) -> object:
        """POST /api/v1/builder/documents/{id}/unpublish · operationId: visualBuilder_unpublishDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/documents/{id}/unpublish", path_params={"id": id}, body=body)

    def visualBuilder_validateDraft(self, id: str, body: object) -> object:
        """POST /api/v1/builder/documents/{id}/validate · operationId: visualBuilder_validateDraft · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/documents/{id}/validate", path_params={"id": id}, body=body)

    def visualBuilder_listVersions(self, id: str) -> object:
        """GET /api/v1/builder/documents/{id}/versions · operationId: visualBuilder_listVersions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/documents/{id}/versions", path_params={"id": id})

    def visualBuilder_restoreVersion(self, id: str, versionId: str, body: object) -> object:
        """POST /api/v1/builder/documents/{id}/versions/{versionId}/restore · operationId: visualBuilder_restoreVersion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/documents/{id}/versions/{versionId}/restore", path_params={"id": id, "versionId": versionId}, body=body)

    def visualBuilder_importDocument(self, body: object) -> object:
        """POST /api/v1/builder/documents/import · operationId: visualBuilder_importDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/documents/import", body=body)

    def visualBuilder_listExperiments(self) -> object:
        """GET /api/v1/builder/experiments · operationId: visualBuilder_listExperiments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/experiments")

    def visualBuilder_createExperiment(self, body: object) -> object:
        """POST /api/v1/builder/experiments · operationId: visualBuilder_createExperiment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/experiments", body=body)

    def visualBuilder_setExperimentStatus(self, id: str, body: object) -> object:
        """PATCH /api/v1/builder/experiments/{id} · operationId: visualBuilder_setExperimentStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/builder/experiments/{id}", path_params={"id": id}, body=body)

    def visualBuilder_recordConversion(self, id: str, body: object) -> object:
        """POST /api/v1/builder/experiments/{id}/convert · operationId: visualBuilder_recordConversion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/experiments/{id}/convert", path_params={"id": id}, body=body)

    def visualBuilder_listForms(self) -> object:
        """GET /api/v1/builder/forms · operationId: visualBuilder_listForms · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/forms")

    def visualBuilder_saveForm(self, body: object) -> object:
        """PUT /api/v1/builder/forms · operationId: visualBuilder_saveForm · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/builder/forms", body=body)

    def visualBuilder_formSubmissions(self, id: str) -> object:
        """GET /api/v1/builder/forms/{id}/submissions · operationId: visualBuilder_formSubmissions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/forms/{id}/submissions", path_params={"id": id})

    def visualBuilder_submitPublicForm(self, id: str, body: object) -> object:
        """POST /api/v1/builder/forms/{id}/submit · operationId: visualBuilder_submitPublicForm · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/forms/{id}/submit", path_params={"id": id}, body=body)

    def visualBuilder_listMedia(self) -> object:
        """GET /api/v1/builder/media · operationId: visualBuilder_listMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/media")

    def visualBuilder_uploadMedia(self, body: object) -> object:
        """POST /api/v1/builder/media · operationId: visualBuilder_uploadMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/media", body=body)

    def visualBuilder_updateMedia(self, id: str, body: object) -> object:
        """PATCH /api/v1/builder/media/{id} · operationId: visualBuilder_updateMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/builder/media/{id}", path_params={"id": id}, body=body)

    def visualBuilder_deleteMedia(self, id: str) -> object:
        """DELETE /api/v1/builder/media/{id} · operationId: visualBuilder_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/builder/media/{id}", path_params={"id": id})

    def visualBuilder_listMediaFolders(self) -> object:
        """GET /api/v1/builder/media/folders · operationId: visualBuilder_listMediaFolders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/media/folders")

    def visualBuilder_subscribeNewsletter(self, body: object) -> object:
        """POST /api/v1/builder/newsletter/subscribe · operationId: visualBuilder_subscribeNewsletter · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/builder/newsletter/subscribe", body=body)

    def visualBuilder_listPopups(self) -> object:
        """GET /api/v1/builder/popups · operationId: visualBuilder_listPopups · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/popups")

    def visualBuilder_renderPublished(self) -> object:
        """GET /api/v1/builder/render · operationId: visualBuilder_renderPublished · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/render")

    def visualBuilder_getTheme(self) -> object:
        """GET /api/v1/builder/theme · operationId: visualBuilder_getTheme · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/theme")

    def visualBuilder_saveTheme(self, body: object) -> object:
        """PUT /api/v1/builder/theme · operationId: visualBuilder_saveTheme · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/builder/theme", body=body)

    def visualBuilder_widgetCatalog(self) -> object:
        """GET /api/v1/builder/widgets · operationId: visualBuilder_widgetCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/builder/widgets")

    def bundle_listBundles(self) -> object:
        """GET /api/v1/bundles · operationId: bundle_listBundles · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/bundles")

    def bundle_createBundle(self, body: object) -> object:
        """POST /api/v1/bundles · operationId: bundle_createBundle · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/bundles", body=body)

    def businessRule_listRules(self) -> object:
        """GET /api/v1/business-rules/rules · operationId: businessRule_listRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/business-rules/rules")

    def businessRule_createRule(self, body: object) -> object:
        """POST /api/v1/business-rules/rules · operationId: businessRule_createRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/business-rules/rules", body=body)

    def businessRule_executeRule(self, id: str, body: object) -> object:
        """POST /api/v1/business-rules/rules/{id}/execute · operationId: businessRule_executeRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/business-rules/rules/{id}/execute", path_params={"id": id}, body=body)

    def schedulingCalendar_listAvailability(self) -> object:
        """GET /api/v1/calendar/availability · operationId: schedulingCalendar_listAvailability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/calendar/availability")

    def schedulingCalendar_createAvailability(self, body: object) -> object:
        """POST /api/v1/calendar/availability · operationId: schedulingCalendar_createAvailability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/calendar/availability", body=body)

    def schedulingCalendar_addRecurring(self, body: object) -> object:
        """POST /api/v1/calendar/recurring · operationId: schedulingCalendar_addRecurring · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/calendar/recurring", body=body)

    def schedulingCalendar_listResources(self) -> object:
        """GET /api/v1/calendar/resources · operationId: schedulingCalendar_listResources · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/calendar/resources")

    def schedulingCalendar_createResource(self, body: object) -> object:
        """POST /api/v1/calendar/resources · operationId: schedulingCalendar_createResource · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/calendar/resources", body=body)

    def schedulingCalendar_listSyncs(self) -> object:
        """GET /api/v1/calendar/syncs · operationId: schedulingCalendar_listSyncs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/calendar/syncs")

    def schedulingCalendar_createSync(self, body: object) -> object:
        """POST /api/v1/calendar/syncs · operationId: schedulingCalendar_createSync · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/calendar/syncs", body=body)

    def campaign_listCampaigns(self) -> object:
        """GET /api/v1/campaigns · operationId: campaign_listCampaigns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/campaigns")

    def campaign_createCampaign(self, body: object) -> object:
        """POST /api/v1/campaigns · operationId: campaign_createCampaign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/campaigns", body=body)

    def campaign_analytics(self, id: str) -> object:
        """GET /api/v1/campaigns/{id}/analytics · operationId: campaign_analytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/campaigns/{id}/analytics", path_params={"id": id})

    def campaign_sendCampaign(self, id: str, body: object) -> object:
        """POST /api/v1/campaigns/{id}/send · operationId: campaign_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/campaigns/{id}/send", path_params={"id": id}, body=body)

    def catalog_adminApprove(self, productId: str, body: object) -> object:
        """POST /api/v1/catalog/approval/{productId}/admin · operationId: catalog_adminApprove · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/approval/{productId}/admin", path_params={"productId": productId}, body=body)

    def catalog_statusHistory(self, productId: str) -> object:
        """GET /api/v1/catalog/approval/{productId}/history · operationId: catalog_statusHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/approval/{productId}/history", path_params={"productId": productId})

    def catalog_transitionStatus(self, productId: str, body: object) -> object:
        """POST /api/v1/catalog/approval/{productId}/transition · operationId: catalog_transitionStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/approval/{productId}/transition", path_params={"productId": productId}, body=body)

    def catalog_pendingReview(self) -> object:
        """GET /api/v1/catalog/approval/pending · operationId: catalog_pendingReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/approval/pending")

    def catalog_listBrands(self) -> object:
        """GET /api/v1/catalog/brands · operationId: catalog_listBrands · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/brands")

    def catalog_createBrand(self, body: object) -> object:
        """POST /api/v1/catalog/brands · operationId: catalog_createBrand · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/brands", body=body)

    def catalog_getBrand(self, id: str) -> object:
        """GET /api/v1/catalog/brands/{id} · operationId: catalog_getBrand · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/brands/{id}", path_params={"id": id})

    def catalog_updateBrand(self, id: str, body: object) -> object:
        """PUT /api/v1/catalog/brands/{id} · operationId: catalog_updateBrand · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/catalog/brands/{id}", path_params={"id": id}, body=body)

    def catalog_deleteBrand(self, id: str) -> object:
        """DELETE /api/v1/catalog/brands/{id} · operationId: catalog_deleteBrand · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/catalog/brands/{id}", path_params={"id": id})

    def catalog_listCollections(self) -> object:
        """GET /api/v1/catalog/collections · operationId: catalog_listCollections · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/collections")

    def catalog_createCollection(self, body: object) -> object:
        """POST /api/v1/catalog/collections · operationId: catalog_createCollection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/collections", body=body)

    def catalog_getInventory(self, productId: str) -> object:
        """GET /api/v1/catalog/inventory/{productId} · operationId: catalog_getInventory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/inventory/{productId}", path_params={"productId": productId})

    def catalog_adjustInventory(self, productId: str, body: object) -> object:
        """POST /api/v1/catalog/inventory/{productId}/adjust · operationId: catalog_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/inventory/{productId}/adjust", path_params={"productId": productId}, body=body)

    def catalog_listMedia(self, productId: str) -> object:
        """GET /api/v1/catalog/media/{productId} · operationId: catalog_listMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/media/{productId}", path_params={"productId": productId})

    def catalog_addMedia(self, productId: str, body: object) -> object:
        """POST /api/v1/catalog/media/{productId} · operationId: catalog_addMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/media/{productId}", path_params={"productId": productId}, body=body)

    def catalog_listPricingRules(self, productId: str) -> object:
        """GET /api/v1/catalog/pricing/{productId} · operationId: catalog_listPricingRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/pricing/{productId}", path_params={"productId": productId})

    def catalog_finalPrice(self, productId: str) -> object:
        """GET /api/v1/catalog/pricing/{productId}/final · operationId: catalog_finalPrice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/pricing/{productId}/final", path_params={"productId": productId})

    def catalog_createPricingRule(self, productId: str, body: object) -> object:
        """POST /api/v1/catalog/pricing/{productId}/rules · operationId: catalog_createPricingRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/pricing/{productId}/rules", path_params={"productId": productId}, body=body)

    def catalog_getSeo(self, productId: str) -> object:
        """GET /api/v1/catalog/seo/{productId} · operationId: catalog_getSeo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/seo/{productId}", path_params={"productId": productId})

    def catalog_updateSeo(self, productId: str, body: object) -> object:
        """PUT /api/v1/catalog/seo/{productId} · operationId: catalog_updateSeo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/catalog/seo/{productId}", path_params={"productId": productId}, body=body)

    def catalog_listTags(self) -> object:
        """GET /api/v1/catalog/tags · operationId: catalog_listTags · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/tags")

    def catalog_createTag(self, body: object) -> object:
        """POST /api/v1/catalog/tags · operationId: catalog_createTag · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/catalog/tags", body=body)

    def catalog_trendingTags(self) -> object:
        """GET /api/v1/catalog/tags/trending · operationId: catalog_trendingTags · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/catalog/tags/trending")

    def certificationFramework_listCertifications(self) -> object:
        """GET /api/v1/certifications/certifications · operationId: certificationFramework_listCertifications · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/certifications/certifications")

    def certificationFramework_createCertification(self, body: object) -> object:
        """POST /api/v1/certifications/certifications · operationId: certificationFramework_createCertification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/certifications/certifications", body=body)

    def certificationFramework_certify(self, id: str, body: object) -> object:
        """POST /api/v1/certifications/certifications/{id}/certify · operationId: certificationFramework_certify · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/certifications/certifications/{id}/certify", path_params={"id": id}, body=body)

    def certificationFramework_listChecklist(self, id: str) -> object:
        """GET /api/v1/certifications/certifications/{id}/checklist · operationId: certificationFramework_listChecklist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/certifications/certifications/{id}/checklist", path_params={"id": id})

    def certificationFramework_addChecklistItem(self, body: object) -> object:
        """POST /api/v1/certifications/checklist-items · operationId: certificationFramework_addChecklistItem · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/certifications/checklist-items", body=body)

    def chat_adminListFlagged(self) -> object:
        """GET /api/v1/chat/admin/flagged · operationId: chat_adminListFlagged · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/chat/admin/flagged")

    def chat_adminHideMessage(self, id: str, body: object) -> object:
        """POST /api/v1/chat/admin/messages/{id}/hide · operationId: chat_adminHideMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/admin/messages/{id}/hide", path_params={"id": id}, body=body)

    def chat_listMyConversations(self) -> object:
        """GET /api/v1/chat/conversations · operationId: chat_listMyConversations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/chat/conversations")

    def chat_getConversation(self, id: str) -> object:
        """GET /api/v1/chat/conversations/{id} · operationId: chat_getConversation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/chat/conversations/{id}", path_params={"id": id})

    def chat_listMessages(self, id: str) -> object:
        """GET /api/v1/chat/conversations/{id}/messages · operationId: chat_listMessages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/chat/conversations/{id}/messages", path_params={"id": id})

    def chat_sendMessage(self, id: str, body: object) -> object:
        """POST /api/v1/chat/conversations/{id}/messages · operationId: chat_sendMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/conversations/{id}/messages", path_params={"id": id}, body=body)

    def chat_markRead(self, id: str, body: object) -> object:
        """POST /api/v1/chat/conversations/{id}/read · operationId: chat_markRead · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/conversations/{id}/read", path_params={"id": id}, body=body)

    def chat_createDirectConversation(self, body: object) -> object:
        """POST /api/v1/chat/conversations/direct · operationId: chat_createDirectConversation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/conversations/direct", body=body)

    def chat_createSupportConversation(self, body: object) -> object:
        """POST /api/v1/chat/conversations/support · operationId: chat_createSupportConversation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/conversations/support", body=body)

    def chat_flagMessage(self, id: str, body: object) -> object:
        """POST /api/v1/chat/messages/{id}/flag · operationId: chat_flagMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/messages/{id}/flag", path_params={"id": id}, body=body)

    def chat_uploadAttachment(self, body: object) -> object:
        """POST /api/v1/chat/upload · operationId: chat_uploadAttachment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/chat/upload", body=body)

    def cms_createAbTest(self, body: object) -> object:
        """POST /api/v1/cms/ab-tests · operationId: cms_createAbTest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/cms/ab-tests", body=body)

    def cms_listFaq(self) -> object:
        """GET /api/v1/cms/faq · operationId: cms_listFaq · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/cms/faq")

    def cms_createFaq(self, body: object) -> object:
        """POST /api/v1/cms/faq · operationId: cms_createFaq · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/cms/faq", body=body)

    def cms_listLanding(self) -> object:
        """GET /api/v1/cms/landing-pages · operationId: cms_listLanding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/cms/landing-pages")

    def cms_createLanding(self, body: object) -> object:
        """POST /api/v1/cms/landing-pages · operationId: cms_createLanding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/cms/landing-pages", body=body)

    def cms_publishLanding(self, id: str, body: object) -> object:
        """POST /api/v1/cms/landing-pages/{id}/publish · operationId: cms_publishLanding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/cms/landing-pages/{id}/publish", path_params={"id": id}, body=body)

    def collaboration_addMember(self, body: object) -> object:
        """POST /api/v1/collaboration/members · operationId: collaboration_addMember · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/collaboration/members", body=body)

    def collaboration_sendMessage(self, body: object) -> object:
        """POST /api/v1/collaboration/messages · operationId: collaboration_sendMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/collaboration/messages", body=body)

    def collaboration_addNote(self, body: object) -> object:
        """POST /api/v1/collaboration/notes · operationId: collaboration_addNote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/collaboration/notes", body=body)

    def collaboration_openSession(self, body: object) -> object:
        """POST /api/v1/collaboration/sessions · operationId: collaboration_openSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/collaboration/sessions", body=body)

    def collaboration_listMessages(self, sessionId: str) -> object:
        """GET /api/v1/collaboration/sessions/{sessionId}/messages · operationId: collaboration_listMessages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/collaboration/sessions/{sessionId}/messages", path_params={"sessionId": sessionId})

    def collaboration_createWhiteboard(self, body: object) -> object:
        """POST /api/v1/collaboration/whiteboards · operationId: collaboration_createWhiteboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/collaboration/whiteboards", body=body)

    def collaboration_listWorkspaces(self) -> object:
        """GET /api/v1/collaboration/workspaces · operationId: collaboration_listWorkspaces · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/collaboration/workspaces")

    def collaboration_createWorkspace(self, body: object) -> object:
        """POST /api/v1/collaboration/workspaces · operationId: collaboration_createWorkspace · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/collaboration/workspaces", body=body)

    def collaboration_listMembers(self, workspaceId: str) -> object:
        """GET /api/v1/collaboration/workspaces/{workspaceId}/members · operationId: collaboration_listMembers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/collaboration/workspaces/{workspaceId}/members", path_params={"workspaceId": workspaceId})

    def commandCenter_listExecutions(self) -> object:
        """GET /api/v1/command-center/commands · operationId: commandCenter_listExecutions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/command-center/commands")

    def commandCenter_executeCommand(self, body: object) -> object:
        """POST /api/v1/command-center/commands · operationId: commandCenter_executeCommand · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/command-center/commands", body=body)

    def commandCenter_listWidgets(self, dashboardId: str) -> object:
        """GET /api/v1/command-center/dashboards/{dashboardId}/widgets · operationId: commandCenter_listWidgets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/command-center/dashboards/{dashboardId}/widgets", path_params={"dashboardId": dashboardId})

    def commandCenter_addWidget(self, body: object) -> object:
        """POST /api/v1/command-center/widgets · operationId: commandCenter_addWidget · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/command-center/widgets", body=body)

    def unifiedCommerceEngine_listCapabilities(self) -> object:
        """GET /api/v1/commerce-engine/capabilities · operationId: unifiedCommerceEngine_listCapabilities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-engine/capabilities")

    def unifiedCommerceEngine_capabilityForType(self, type: str) -> object:
        """GET /api/v1/commerce-engine/capabilities/{type} · operationId: unifiedCommerceEngine_capabilityForType · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-engine/capabilities/{type}", path_params={"type": type})

    def unifiedCommerceEngine_seedCapabilities(self, body: object) -> object:
        """POST /api/v1/commerce-engine/capabilities/seed · operationId: unifiedCommerceEngine_seedCapabilities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-engine/capabilities/seed", body=body)

    def unifiedCommerceEngine_listInsights(self) -> object:
        """GET /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_listInsights · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-engine/insights")

    def unifiedCommerceEngine_recordInsight(self, body: object) -> object:
        """POST /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_recordInsight · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-engine/insights", body=body)

    def unifiedCommerceEngine_listVendorConfigs(self) -> object:
        """GET /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_listVendorConfigs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-engine/vendor-configs")

    def unifiedCommerceEngine_upsertVendorConfig(self, body: object) -> object:
        """POST /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_upsertVendorConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-engine/vendor-configs", body=body)

    def commerceOS_listAgents(self) -> object:
        """GET /api/v1/commerce-os/agents · operationId: commerceOS_listAgents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-os/agents")

    def commerceOS_registerAgent(self, body: object) -> object:
        """POST /api/v1/commerce-os/agents · operationId: commerceOS_registerAgent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/agents", body=body)

    def commerceOS_activateAgent(self, id: str, body: object) -> object:
        """PUT /api/v1/commerce-os/agents/{id}/activate · operationId: commerceOS_activateAgent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/commerce-os/agents/{id}/activate", path_params={"id": id}, body=body)

    def commerceOS_listTasks(self) -> object:
        """GET /api/v1/commerce-os/agents/tasks · operationId: commerceOS_listTasks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-os/agents/tasks")

    def commerceOS_dispatchTask(self, body: object) -> object:
        """POST /api/v1/commerce-os/agents/tasks · operationId: commerceOS_dispatchTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/agents/tasks", body=body)

    def commerceOS_completeTask(self, id: str, body: object) -> object:
        """PUT /api/v1/commerce-os/agents/tasks/{id}/complete · operationId: commerceOS_completeTask · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/commerce-os/agents/tasks/{id}/complete", path_params={"id": id}, body=body)

    def commerceOS_listAlerts(self) -> object:
        """GET /api/v1/commerce-os/alerts · operationId: commerceOS_listAlerts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-os/alerts")

    def commerceOS_createAlert(self, body: object) -> object:
        """POST /api/v1/commerce-os/alerts · operationId: commerceOS_createAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/alerts", body=body)

    def commerceOS_acknowledgeAlert(self, id: str, body: object) -> object:
        """PUT /api/v1/commerce-os/alerts/{id}/acknowledge · operationId: commerceOS_acknowledgeAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/commerce-os/alerts/{id}/acknowledge", path_params={"id": id}, body=body)

    def commerceOS_resolveAlert(self, id: str, body: object) -> object:
        """PUT /api/v1/commerce-os/alerts/{id}/resolve · operationId: commerceOS_resolveAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/commerce-os/alerts/{id}/resolve", path_params={"id": id}, body=body)

    def commerceOS_listContracts(self) -> object:
        """GET /api/v1/commerce-os/contracts · operationId: commerceOS_listContracts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-os/contracts")

    def commerceOS_createContract(self, body: object) -> object:
        """POST /api/v1/commerce-os/contracts · operationId: commerceOS_createContract · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/contracts", body=body)

    def commerceOS_executeContract(self, id: str, body: object) -> object:
        """PUT /api/v1/commerce-os/contracts/{id}/execute · operationId: commerceOS_executeContract · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/commerce-os/contracts/{id}/execute", path_params={"id": id}, body=body)

    def commerceOS_listDashboards(self) -> object:
        """GET /api/v1/commerce-os/dashboards · operationId: commerceOS_listDashboards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-os/dashboards")

    def commerceOS_createDashboard(self, body: object) -> object:
        """POST /api/v1/commerce-os/dashboards · operationId: commerceOS_createDashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/dashboards", body=body)

    def commerceOS_listIdentities(self) -> object:
        """GET /api/v1/commerce-os/identities · operationId: commerceOS_listIdentities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commerce-os/identities")

    def commerceOS_createIdentity(self, body: object) -> object:
        """POST /api/v1/commerce-os/identities · operationId: commerceOS_createIdentity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/identities", body=body)

    def commerceOS_addCredential(self, id: str, body: object) -> object:
        """POST /api/v1/commerce-os/identities/{id}/credentials · operationId: commerceOS_addCredential · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commerce-os/identities/{id}/credentials", path_params={"id": id}, body=body)

    def commission_adminList(self) -> object:
        """GET /api/v1/commissions/admin/records · operationId: commission_adminList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commissions/admin/records")

    def commission_resolveRate(self, body: object) -> object:
        """POST /api/v1/commissions/resolve · operationId: commission_resolveRate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commissions/resolve", body=body)

    def commission_listRules(self) -> object:
        """GET /api/v1/commissions/rules · operationId: commission_listRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commissions/rules")

    def commission_createRule(self, body: object) -> object:
        """POST /api/v1/commissions/rules · operationId: commission_createRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/commissions/rules", body=body)

    def commission_updateRule(self, id: str, body: object) -> object:
        """PUT /api/v1/commissions/rules/{id} · operationId: commission_updateRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/commissions/rules/{id}", path_params={"id": id}, body=body)

    def commission_vendorSummary(self) -> object:
        """GET /api/v1/commissions/vendor/summary · operationId: commission_vendorSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/commissions/vendor/summary")

    def community_join(self, productId: str, body: object) -> object:
        """POST /api/v1/communities/{productId}/join · operationId: community_join · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/communities/{productId}/join", path_params={"productId": productId}, body=body)

    def community_listMembers(self, productId: str) -> object:
        """GET /api/v1/communities/{productId}/members · operationId: community_listMembers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/communities/{productId}/members", path_params={"productId": productId})

    def community_moderate(self, productId: str, body: object) -> object:
        """POST /api/v1/communities/{productId}/moderate · operationId: community_moderate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/communities/{productId}/moderate", path_params={"productId": productId}, body=body)

    def community_listPosts(self, productId: str) -> object:
        """GET /api/v1/communities/{productId}/posts · operationId: community_listPosts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/communities/{productId}/posts", path_params={"productId": productId})

    def community_createPost(self, productId: str, body: object) -> object:
        """POST /api/v1/communities/{productId}/posts · operationId: community_createPost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/communities/{productId}/posts", path_params={"productId": productId}, body=body)

    def communityPlatform_createEvent(self, body: object) -> object:
        """POST /api/v1/community-platform/events · operationId: communityPlatform_createEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/community-platform/events", body=body)

    def communityPlatform_createGroup(self, body: object) -> object:
        """POST /api/v1/community-platform/groups · operationId: communityPlatform_createGroup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/community-platform/groups", body=body)

    def consentPrivacy_createVersion(self, body: object) -> object:
        """POST /api/v1/consent-center/consent-versions · operationId: consentPrivacy_createVersion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/consent-center/consent-versions", body=body)

    def consentPrivacy_listConsents(self) -> object:
        """GET /api/v1/consent-center/consents · operationId: consentPrivacy_listConsents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/consent-center/consents")

    def consentPrivacy_setConsent(self, body: object) -> object:
        """POST /api/v1/consent-center/consents · operationId: consentPrivacy_setConsent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/consent-center/consents", body=body)

    def consentPrivacy_listRequests(self) -> object:
        """GET /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_listRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/consent-center/privacy-requests")

    def consentPrivacy_createRequest(self, body: object) -> object:
        """POST /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_createRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/consent-center/privacy-requests", body=body)

    def contentIntelligence_listAssets(self) -> object:
        """GET /api/v1/content-intelligence/assets · operationId: contentIntelligence_listAssets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/content-intelligence/assets")

    def contentIntelligence_registerAsset(self, body: object) -> object:
        """POST /api/v1/content-intelligence/assets · operationId: contentIntelligence_registerAsset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/content-intelligence/assets", body=body)

    def contentIntelligence_listTags(self, assetId: str) -> object:
        """GET /api/v1/content-intelligence/assets/{assetId}/tags · operationId: contentIntelligence_listTags · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/content-intelligence/assets/{assetId}/tags", path_params={"assetId": assetId})

    def contentIntelligence_classifyAsset(self, body: object) -> object:
        """POST /api/v1/content-intelligence/classifications · operationId: contentIntelligence_classifyAsset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/content-intelligence/classifications", body=body)

    def contentIntelligence_tagAsset(self, body: object) -> object:
        """POST /api/v1/content-intelligence/tags · operationId: contentIntelligence_tagAsset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/content-intelligence/tags", body=body)

    def contentIntelligence_listTranscodes(self) -> object:
        """GET /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_listTranscodes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/content-intelligence/transcode-jobs")

    def contentIntelligence_createTranscode(self, body: object) -> object:
        """POST /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_createTranscode · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/content-intelligence/transcode-jobs", body=body)

    def contractLifecycle_addApproval(self, body: object) -> object:
        """POST /api/v1/contracts-clm/approvals · operationId: contractLifecycle_addApproval · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/contracts-clm/approvals", body=body)

    def contractLifecycle_addClause(self, body: object) -> object:
        """POST /api/v1/contracts-clm/clauses · operationId: contractLifecycle_addClause · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/contracts-clm/clauses", body=body)

    def contractLifecycle_listApprovals(self, contractId: str) -> object:
        """GET /api/v1/contracts-clm/contracts/{contractId}/approvals · operationId: contractLifecycle_listApprovals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/contracts-clm/contracts/{contractId}/approvals", path_params={"contractId": contractId})

    def contractLifecycle_listClauses(self, contractId: str) -> object:
        """GET /api/v1/contracts-clm/contracts/{contractId}/clauses · operationId: contractLifecycle_listClauses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/contracts-clm/contracts/{contractId}/clauses", path_params={"contractId": contractId})

    def contractLifecycle_listObligations(self, contractId: str) -> object:
        """GET /api/v1/contracts-clm/contracts/{contractId}/obligations · operationId: contractLifecycle_listObligations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/contracts-clm/contracts/{contractId}/obligations", path_params={"contractId": contractId})

    def contractLifecycle_addObligation(self, body: object) -> object:
        """POST /api/v1/contracts-clm/obligations · operationId: contractLifecycle_addObligation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/contracts-clm/obligations", body=body)

    def contractLifecycle_listRenewals(self) -> object:
        """GET /api/v1/contracts-clm/renewals · operationId: contractLifecycle_listRenewals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/contracts-clm/renewals")

    def contractLifecycle_scheduleRenewal(self, body: object) -> object:
        """POST /api/v1/contracts-clm/renewals · operationId: contractLifecycle_scheduleRenewal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/contracts-clm/renewals", body=body)

    def contractLifecycle_versionContract(self, body: object) -> object:
        """POST /api/v1/contracts-clm/versions · operationId: contractLifecycle_versionContract · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/contracts-clm/versions", body=body)

    def coupon_listCoupons(self) -> object:
        """GET /api/v1/coupons · operationId: coupon_listCoupons · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/coupons")

    def coupon_createCoupon(self, body: object) -> object:
        """POST /api/v1/coupons · operationId: coupon_createCoupon · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/coupons", body=body)

    def coupon_validateCoupon(self, body: object) -> object:
        """POST /api/v1/coupons/validate · operationId: coupon_validateCoupon · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/coupons/validate", body=body)

    def course_listChapters(self, productId: str) -> object:
        """GET /api/v1/courses/{productId}/chapters · operationId: course_listChapters · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/courses/{productId}/chapters", path_params={"productId": productId})

    def course_createChapter(self, productId: str, body: object) -> object:
        """POST /api/v1/courses/{productId}/chapters · operationId: course_createChapter · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/courses/{productId}/chapters", path_params={"productId": productId}, body=body)

    def course_enroll(self, productId: str, body: object) -> object:
        """POST /api/v1/courses/{productId}/enroll · operationId: course_enroll · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/courses/{productId}/enroll", path_params={"productId": productId}, body=body)

    def course_getEnrollment(self, productId: str) -> object:
        """GET /api/v1/courses/{productId}/enrollment · operationId: course_getEnrollment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/courses/{productId}/enrollment", path_params={"productId": productId})

    def course_createLesson(self, productId: str, body: object) -> object:
        """POST /api/v1/courses/{productId}/lessons · operationId: course_createLesson · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/courses/{productId}/lessons", path_params={"productId": productId}, body=body)

    def course_updateProgress(self, productId: str, body: object) -> object:
        """POST /api/v1/courses/{productId}/progress · operationId: course_updateProgress · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/courses/{productId}/progress", path_params={"productId": productId}, body=body)

    def creator_listMyDigital(self) -> object:
        """GET /api/v1/creator/digital · operationId: creator_listMyDigital · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/digital")

    def creator_createDigital(self, body: object) -> object:
        """POST /api/v1/creator/digital · operationId: creator_createDigital · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/digital", body=body)

    def creator_uploadDigitalArtifact(self, productId: str) -> object:
        """POST /api/v1/creator/digital/{productId}/private-artifact · operationId: creator_uploadDigitalArtifact · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/digital/{productId}/private-artifact", path_params={"productId": productId})

    def creator_mintLicenses(self, body: object) -> object:
        """POST /api/v1/creator/digital/mint-licenses · operationId: creator_mintLicenses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/digital/mint-licenses", body=body)

    def creator_createPrivateDigital(self) -> object:
        """POST /api/v1/creator/digital/private · operationId: creator_createPrivateDigital · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/digital/private")

    def creator_leaderboard(self) -> object:
        """GET /api/v1/creator/leaderboard · operationId: creator_leaderboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/leaderboard")

    def creator_myLibrary(self) -> object:
        """GET /api/v1/creator/library · operationId: creator_myLibrary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/library")

    def creator_downloadPrivateContent(self, digitalProductId: str) -> object:
        """GET /api/v1/creator/library/{digitalProductId}/content · operationId: creator_downloadPrivateContent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/library/{digitalProductId}/content", path_params={"digitalProductId": digitalProductId})

    def creator_download(self, digitalProductId: str, body: object) -> object:
        """POST /api/v1/creator/library/{digitalProductId}/download · operationId: creator_download · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/library/{digitalProductId}/download", path_params={"digitalProductId": digitalProductId}, body=body)

    def creator_verifyLicense(self, body: object) -> object:
        """POST /api/v1/creator/licenses/verify · operationId: creator_verifyLicense · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/licenses/verify", body=body)

    def creator_getOnboarding(self) -> object:
        """GET /api/v1/creator/onboarding · operationId: creator_getOnboarding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/onboarding")

    def creator_completeStep(self, body: object) -> object:
        """POST /api/v1/creator/onboarding/complete · operationId: creator_completeStep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/onboarding/complete", body=body)

    def creator_saveOnboardingPayment(self, body: object) -> object:
        """PUT /api/v1/creator/onboarding/payment · operationId: creator_saveOnboardingPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/creator/onboarding/payment", body=body)

    def creator_upsertProgress(self, body: object) -> object:
        """POST /api/v1/creator/progress · operationId: creator_upsertProgress · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/creator/progress", body=body)

    def creator_getProgress(self, digitalProductId: str) -> object:
        """GET /api/v1/creator/progress/{digitalProductId} · operationId: creator_getProgress · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/progress/{digitalProductId}", path_params={"digitalProductId": digitalProductId})

    def creator_myCreatorStats(self) -> object:
        """GET /api/v1/creator/stats · operationId: creator_myCreatorStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/creator/stats")

    def customer360_churn(self, userId: str, body: object) -> object:
        """POST /api/v1/crm/churn/{userId} · operationId: customer360_churn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/crm/churn/{userId}", path_params={"userId": userId}, body=body)

    def customer360_getProfile(self, userId: str) -> object:
        """GET /api/v1/crm/profiles/{userId} · operationId: customer360_getProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/crm/profiles/{userId}", path_params={"userId": userId})

    def customer360_timeline(self, userId: str) -> object:
        """GET /api/v1/crm/profiles/{userId}/timeline · operationId: customer360_timeline · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/crm/profiles/{userId}/timeline", path_params={"userId": userId})

    def customer360_createTicket(self, body: object) -> object:
        """POST /api/v1/crm/support-tickets · operationId: customer360_createTicket · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/crm/support-tickets", body=body)

    def customer360_updateTicket(self, id: str, body: object) -> object:
        """PATCH /api/v1/crm/support-tickets/{id} · operationId: customer360_updateTicket · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/crm/support-tickets/{id}", path_params={"id": id}, body=body)

    def customer360_escalateTicket(self, id: str, body: object) -> object:
        """POST /api/v1/crm/support-tickets/{id}/escalate · operationId: customer360_escalateTicket · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/crm/support-tickets/{id}/escalate", path_params={"id": id}, body=body)

    def customer360_myTickets(self) -> object:
        """GET /api/v1/crm/support-tickets/mine · operationId: customer360_myTickets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/crm/support-tickets/mine")

    def customer360_supportQueue(self) -> object:
        """GET /api/v1/crm/support-tickets/queue · operationId: customer360_supportQueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/crm/support-tickets/queue")

    def currency_auditLog(self) -> object:
        """GET /api/v1/currency/audit · operationId: currency_auditLog · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/audit")

    def currency_getConfig(self) -> object:
        """GET /api/v1/currency/config · operationId: currency_getConfig · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/config")

    def currency_putConfig(self, body: object) -> object:
        """PUT /api/v1/currency/config · operationId: currency_putConfig · public endpoint (no bearer token required)"""
        return self._client.request("PUT", "/api/v1/currency/config", body=body)

    def currency_defaultCurrencyConfirm(self, body: object) -> object:
        """POST /api/v1/currency/config/default-currency/confirm · operationId: currency_defaultCurrencyConfirm · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/currency/config/default-currency/confirm", body=body)

    def currency_defaultCurrencyPreview(self, body: object) -> object:
        """POST /api/v1/currency/config/default-currency/preview · operationId: currency_defaultCurrencyPreview · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/currency/config/default-currency/preview", body=body)

    def currency_convert(self) -> object:
        """GET /api/v1/currency/convert · operationId: currency_convert · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/convert")

    def currency_listingCurrencies(self) -> object:
        """GET /api/v1/currency/listing-currencies · operationId: currency_listingCurrencies · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/listing-currencies")

    def currency_listingPrice(self, entityType: str, entityId: str) -> object:
        """GET /api/v1/currency/listing-price/{entityType}/{entityId} · operationId: currency_listingPrice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/currency/listing-price/{entityType}/{entityId}", path_params={"entityType": entityType, "entityId": entityId})

    def currency_listingPricesBatch(self, body: object) -> object:
        """POST /api/v1/currency/listing-prices · operationId: currency_listingPricesBatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/currency/listing-prices", body=body)

    def currency_getProviderCredential(self) -> object:
        """GET /api/v1/currency/provider-credential · operationId: currency_getProviderCredential · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/provider-credential")

    def currency_putProviderCredential(self, body: object) -> object:
        """PUT /api/v1/currency/provider-credential · operationId: currency_putProviderCredential · public endpoint (no bearer token required)"""
        return self._client.request("PUT", "/api/v1/currency/provider-credential", body=body)

    def currency_quote(self, body: object) -> object:
        """POST /api/v1/currency/quote · operationId: currency_quote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/currency/quote", body=body)

    def currency_rates(self) -> object:
        """GET /api/v1/currency/rates · operationId: currency_rates · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/rates")

    def currency_putManualRate(self, body: object) -> object:
        """PUT /api/v1/currency/rates/manual · operationId: currency_putManualRate · public endpoint (no bearer token required)"""
        return self._client.request("PUT", "/api/v1/currency/rates/manual", body=body)

    def currency_getSyncStatus(self) -> object:
        """GET /api/v1/currency/sync · operationId: currency_getSyncStatus · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/currency/sync")

    def currency_triggerSync(self, body: object) -> object:
        """POST /api/v1/currency/sync · operationId: currency_triggerSync · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/currency/sync", body=body)

    def currency_adminTestConversion(self, body: object) -> object:
        """POST /api/v1/currency/test-conversion · operationId: currency_adminTestConversion · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/currency/test-conversion", body=body)

    def customerCareWorkforce_listProfiles(self) -> object:
        """GET /api/v1/customer-care/agents · operationId: customerCareWorkforce_listProfiles · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer-care/agents")

    def customerCareWorkforce_listAnalytics(self) -> object:
        """GET /api/v1/customer-care/analytics · operationId: customerCareWorkforce_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer-care/analytics")

    def customerCareWorkforce_upsertAnalytics(self, body: object) -> object:
        """POST /api/v1/customer-care/analytics · operationId: customerCareWorkforce_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/analytics", body=body)

    def customerCareWorkforce_listConversations(self) -> object:
        """GET /api/v1/customer-care/conversations · operationId: customerCareWorkforce_listConversations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer-care/conversations")

    def customerCareWorkforce_createConversation(self, body: object) -> object:
        """POST /api/v1/customer-care/conversations · operationId: customerCareWorkforce_createConversation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/conversations", body=body)

    def customerCareWorkforce_updateConversation(self, id: str, body: object) -> object:
        """PATCH /api/v1/customer-care/conversations/{id} · operationId: customerCareWorkforce_updateConversation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/customer-care/conversations/{id}", path_params={"id": id}, body=body)

    def customerCareWorkforce_appendMessage(self, id: str, body: object) -> object:
        """POST /api/v1/customer-care/conversations/{id}/messages · operationId: customerCareWorkforce_appendMessage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/conversations/{id}/messages", path_params={"id": id}, body=body)

    def customerCareWorkforce_listEscalations(self) -> object:
        """GET /api/v1/customer-care/escalations · operationId: customerCareWorkforce_listEscalations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer-care/escalations")

    def customerCareWorkforce_createEscalation(self, body: object) -> object:
        """POST /api/v1/customer-care/escalations · operationId: customerCareWorkforce_createEscalation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/escalations", body=body)

    def customerCareWorkforce_resolveEscalation(self, id: str, body: object) -> object:
        """POST /api/v1/customer-care/escalations/{id}/resolve · operationId: customerCareWorkforce_resolveEscalation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/escalations/{id}/resolve", path_params={"id": id}, body=body)

    def customerCareWorkforce_assignIdentities(self, body: object) -> object:
        """POST /api/v1/customer-care/identities · operationId: customerCareWorkforce_assignIdentities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/identities", body=body)

    def customerCareWorkforce_listSupervisionEvents(self) -> object:
        """GET /api/v1/customer-care/supervision · operationId: customerCareWorkforce_listSupervisionEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer-care/supervision")

    def customerCareWorkforce_createSupervisionEvent(self, body: object) -> object:
        """POST /api/v1/customer-care/supervision · operationId: customerCareWorkforce_createSupervisionEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/supervision", body=body)

    def customerCareWorkforce_visualDiscoveryConversational(self, body: object) -> object:
        """POST /api/v1/customer-care/visual-discovery · operationId: customerCareWorkforce_visualDiscoveryConversational · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer-care/visual-discovery", body=body)

    def invoice_listCustomerInvoices(self) -> object:
        """GET /api/v1/customer/invoices · operationId: invoice_listCustomerInvoices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer/invoices")

    def invoice_getCustomerInvoice(self, id: str) -> object:
        """GET /api/v1/customer/invoices/{id} · operationId: invoice_getCustomerInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer/invoices/{id}", path_params={"id": id})

    def invoice_initiatePayment(self, id: str, body: object) -> object:
        """POST /api/v1/customer/invoices/{id}/pay · operationId: invoice_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/customer/invoices/{id}/pay", path_params={"id": id}, body=body)

    def invoice_downloadCustomerInvoicePdf(self, id: str) -> object:
        """GET /api/v1/customer/invoices/{id}/pdf · operationId: invoice_downloadCustomerInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/customer/invoices/{id}/pdf", path_params={"id": id})

    def dataGovernance_listCatalog(self) -> object:
        """GET /api/v1/data-governance/catalog · operationId: dataGovernance_listCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/data-governance/catalog")

    def dataGovernance_createCatalog(self, body: object) -> object:
        """POST /api/v1/data-governance/catalog · operationId: dataGovernance_createCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/data-governance/catalog", body=body)

    def dataGovernance_complianceReports(self) -> object:
        """GET /api/v1/data-governance/compliance-reports · operationId: dataGovernance_complianceReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/data-governance/compliance-reports")

    def dataGovernance_qualityReports(self) -> object:
        """GET /api/v1/data-governance/quality-reports · operationId: dataGovernance_qualityReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/data-governance/quality-reports")

    def dataMesh_listContracts(self) -> object:
        """GET /api/v1/data-mesh/contracts · operationId: dataMesh_listContracts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/data-mesh/contracts")

    def dataMesh_createContract(self, body: object) -> object:
        """POST /api/v1/data-mesh/contracts · operationId: dataMesh_createContract · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/data-mesh/contracts", body=body)

    def dataMesh_listProducts(self) -> object:
        """GET /api/v1/data-mesh/products · operationId: dataMesh_listProducts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/data-mesh/products")

    def dataMesh_createProduct(self, body: object) -> object:
        """POST /api/v1/data-mesh/products · operationId: dataMesh_createProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/data-mesh/products", body=body)

    def dataPlatform_createEtl(self, body: object) -> object:
        """POST /api/v1/data-platform/etl-jobs · operationId: dataPlatform_createEtl · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/data-platform/etl-jobs", body=body)

    def dataPlatform_createLake(self, body: object) -> object:
        """POST /api/v1/data-platform/lakes · operationId: dataPlatform_createLake · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/data-platform/lakes", body=body)

    def decisionManagement_listTables(self) -> object:
        """GET /api/v1/decision-management/tables · operationId: decisionManagement_listTables · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/decision-management/tables")

    def decisionManagement_createTable(self, body: object) -> object:
        """POST /api/v1/decision-management/tables · operationId: decisionManagement_createTable · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/decision-management/tables", body=body)

    def decisionManagement_listTrees(self) -> object:
        """GET /api/v1/decision-management/trees · operationId: decisionManagement_listTrees · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/decision-management/trees")

    def decisionManagement_createTree(self, body: object) -> object:
        """POST /api/v1/decision-management/trees · operationId: decisionManagement_createTree · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/decision-management/trees", body=body)

    def deliveryFramework_listEvolutionReviews(self) -> object:
        """GET /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_listEvolutionReviews · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery-framework/evolution-reviews")

    def deliveryFramework_createEvolutionReview(self, body: object) -> object:
        """POST /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_createEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/evolution-reviews", body=body)

    def deliveryFramework_completeEvolutionReview(self, id: str, body: object) -> object:
        """POST /api/v1/delivery-framework/evolution-reviews/{id}/complete · operationId: deliveryFramework_completeEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/evolution-reviews/{id}/complete", path_params={"id": id}, body=body)

    def deliveryFramework_listPipelines(self) -> object:
        """GET /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_listPipelines · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery-framework/pipelines")

    def deliveryFramework_createPipelineStage(self, body: object) -> object:
        """POST /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_createPipelineStage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/pipelines", body=body)

    def deliveryFramework_setGatePassed(self, id: str, body: object) -> object:
        """POST /api/v1/delivery-framework/pipelines/{id}/gate · operationId: deliveryFramework_setGatePassed · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/pipelines/{id}/gate", path_params={"id": id}, body=body)

    def deliveryFramework_listRefImpls(self) -> object:
        """GET /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_listRefImpls · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery-framework/reference-implementations")

    def deliveryFramework_addRefImpl(self, body: object) -> object:
        """POST /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_addRefImpl · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/reference-implementations", body=body)

    def deliveryFramework_listRepositories(self) -> object:
        """GET /api/v1/delivery-framework/repositories · operationId: deliveryFramework_listRepositories · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery-framework/repositories")

    def deliveryFramework_createRepository(self, body: object) -> object:
        """POST /api/v1/delivery-framework/repositories · operationId: deliveryFramework_createRepository · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/repositories", body=body)

    def deliveryFramework_markPopulated(self, id: str, body: object) -> object:
        """POST /api/v1/delivery-framework/repositories/{id}/populate · operationId: deliveryFramework_markPopulated · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery-framework/repositories/{id}/populate", path_params={"id": id}, body=body)

    def delivery_listAddresses(self) -> object:
        """GET /api/v1/delivery/addresses · operationId: delivery_listAddresses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/addresses")

    def delivery_createAddress(self, body: object) -> object:
        """POST /api/v1/delivery/addresses · operationId: delivery_createAddress · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/addresses", body=body)

    def delivery_updateAddress(self, id: str, body: object) -> object:
        """PATCH /api/v1/delivery/addresses/{id} · operationId: delivery_updateAddress · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/delivery/addresses/{id}", path_params={"id": id}, body=body)

    def delivery_deleteAddress(self, id: str) -> object:
        """DELETE /api/v1/delivery/addresses/{id} · operationId: delivery_deleteAddress · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/delivery/addresses/{id}", path_params={"id": id})

    def delivery_listOptions(self, body: object) -> object:
        """POST /api/v1/delivery/options · operationId: delivery_listOptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/options", body=body)

    def delivery_orderShipments(self, orderId: str) -> object:
        """GET /api/v1/delivery/orders/{orderId}/shipments · operationId: delivery_orderShipments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/orders/{orderId}/shipments", path_params={"orderId": orderId})

    def delivery_trackOrder(self, orderId: str) -> object:
        """GET /api/v1/delivery/orders/{orderId}/tracking · operationId: delivery_trackOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/orders/{orderId}/tracking", path_params={"orderId": orderId})

    def delivery_myPickupParcels(self) -> object:
        """GET /api/v1/delivery/pickup-parcels · operationId: delivery_myPickupParcels · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/pickup-parcels")

    def delivery_pickupPoints(self) -> object:
        """GET /api/v1/delivery/pickup-points · operationId: delivery_pickupPoints · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/pickup-points")

    def delivery_createQuote(self, body: object) -> object:
        """POST /api/v1/delivery/quotes · operationId: delivery_createQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/quotes", body=body)

    def delivery_getQuote(self, quoteRef: str) -> object:
        """GET /api/v1/delivery/quotes/{quoteRef} · operationId: delivery_getQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/quotes/{quoteRef}", path_params={"quoteRef": quoteRef})

    def delivery_listReturns(self) -> object:
        """GET /api/v1/delivery/returns · operationId: delivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/returns")

    def delivery_requestReturn(self, body: object) -> object:
        """POST /api/v1/delivery/returns · operationId: delivery_requestReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/returns", body=body)

    def delivery_getReturn(self, id: str) -> object:
        """GET /api/v1/delivery/returns/{id} · operationId: delivery_getReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/returns/{id}", path_params={"id": id})

    def delivery_returnEligibility(self, orderId: str) -> object:
        """GET /api/v1/delivery/returns/eligibility/{orderId} · operationId: delivery_returnEligibility · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/returns/eligibility/{orderId}", path_params={"orderId": orderId})

    def delivery_confirmDelivery(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/delivery/shipments/{shipmentId}/confirm-delivery · operationId: delivery_confirmDelivery · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/shipments/{shipmentId}/confirm-delivery", path_params={"shipmentId": shipmentId}, body=body)

    def delivery_confirmDeliveryWithEvidence(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/delivery/shipments/{shipmentId}/confirm-evidence · operationId: delivery_confirmDeliveryWithEvidence · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/shipments/{shipmentId}/confirm-evidence", path_params={"shipmentId": shipmentId}, body=body)

    def delivery_requestDeliveryCode(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/delivery/shipments/{shipmentId}/delivery-code · operationId: delivery_requestDeliveryCode · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/delivery/shipments/{shipmentId}/delivery-code", path_params={"shipmentId": shipmentId}, body=body)

    def delivery_trackShipment(self, trackingNumber: str) -> object:
        """GET /api/v1/delivery/track/{trackingNumber} · operationId: delivery_trackShipment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/delivery/track/{trackingNumber}", path_params={"trackingNumber": trackingNumber})

    def giftCardApiAdmin_listApps(self) -> object:
        """GET /api/v1/developer/admin/apps · operationId: giftCardApiAdmin_listApps · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developer/admin/apps")

    def giftCardApiAdmin_configureApp(self, userId: str, body: object) -> object:
        """PATCH /api/v1/developer/admin/apps/{userId} · operationId: giftCardApiAdmin_configureApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/developer/admin/apps/{userId}", path_params={"userId": userId}, body=body)

    def giftCardApiAdmin_approveApp(self, userId: str, body: object) -> object:
        """POST /api/v1/developer/admin/apps/{userId}/approval · operationId: giftCardApiAdmin_approveApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/admin/apps/{userId}/approval", path_params={"userId": userId}, body=body)

    def giftCardApiAdmin_auditLog(self) -> object:
        """GET /api/v1/developer/admin/audit · operationId: giftCardApiAdmin_auditLog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developer/admin/audit")

    def giftCardApiAdmin_configureKey(self, keyId: str, body: object) -> object:
        """PATCH /api/v1/developer/admin/keys/{keyId} · operationId: giftCardApiAdmin_configureKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/developer/admin/keys/{keyId}", path_params={"keyId": keyId}, body=body)

    def giftCardApiAdmin_revokeKey(self, keyId: str, body: object) -> object:
        """POST /api/v1/developer/admin/keys/{keyId}/revoke · operationId: giftCardApiAdmin_revokeKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/admin/keys/{keyId}/revoke", path_params={"keyId": keyId}, body=body)

    def giftCardApiAdmin_usageStats(self) -> object:
        """GET /api/v1/developer/admin/usage · operationId: giftCardApiAdmin_usageStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developer/admin/usage")

    def developerPlatform_listKeys(self) -> object:
        """GET /api/v1/developer/api-keys · operationId: developerPlatform_listKeys · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developer/api-keys")

    def developerPlatform_createKey(self, body: object) -> object:
        """POST /api/v1/developer/api-keys · operationId: developerPlatform_createKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/api-keys", body=body)

    def developerPlatform_revokeKey(self, id: str) -> object:
        """DELETE /api/v1/developer/api-keys/{id} · operationId: developerPlatform_revokeKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/developer/api-keys/{id}", path_params={"id": id})

    def developerPlatform_rotateKey(self, id: str, body: object) -> object:
        """POST /api/v1/developer/api-keys/{id}/rotate · operationId: developerPlatform_rotateKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/api-keys/{id}/rotate", path_params={"id": id}, body=body)

    def developerPlatform_productionAccessRequest(self, body: object) -> object:
        """POST /api/v1/developer/production-access · operationId: developerPlatform_productionAccessRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/production-access", body=body)

    def developerPlatform_usage(self) -> object:
        """GET /api/v1/developer/usage · operationId: developerPlatform_usage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developer/usage")

    def developerPlatform_listHooks(self) -> object:
        """GET /api/v1/developer/webhooks · operationId: developerPlatform_listHooks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developer/webhooks")

    def developerPlatform_createHook(self, body: object) -> object:
        """POST /api/v1/developer/webhooks · operationId: developerPlatform_createHook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/webhooks", body=body)

    def developerPlatform_deleteHook(self, id: str) -> object:
        """DELETE /api/v1/developer/webhooks/{id} · operationId: developerPlatform_deleteHook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/developer/webhooks/{id}", path_params={"id": id})

    def developerPlatform_rotateHookSecret(self, id: str, body: object) -> object:
        """POST /api/v1/developer/webhooks/{id}/rotate-secret · operationId: developerPlatform_rotateHookSecret · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developer/webhooks/{id}/rotate-secret", path_params={"id": id}, body=body)

    def developers_createKey(self, body: object) -> object:
        """POST /api/v1/developers/api-keys · operationId: developers_createKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developers/api-keys", body=body)

    def developers_rotateKey(self, id: str, body: object) -> object:
        """POST /api/v1/developers/api-keys/{id}/rotate · operationId: developers_rotateKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/developers/api-keys/{id}/rotate", path_params={"id": id}, body=body)

    def developers_me(self) -> object:
        """GET /api/v1/developers/me · operationId: developers_me · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/developers/me")

    def developers_meSession(self) -> object:
        """GET /api/v1/developers/me/session · operationId: developers_meSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/developers/me/session")

    def digitalIdentity_createCredential(self, body: object) -> object:
        """POST /api/v1/digital-identity/credentials · operationId: digitalIdentity_createCredential · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-identity/credentials", body=body)

    def digitalIdentity_listCredentials(self, identityId: str) -> object:
        """GET /api/v1/digital-identity/identities/{identityId}/credentials · operationId: digitalIdentity_listCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/digital-identity/identities/{identityId}/credentials", path_params={"identityId": identityId})

    def digitalIdentity_addTrustChain(self, body: object) -> object:
        """POST /api/v1/digital-identity/trust-chains · operationId: digitalIdentity_addTrustChain · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-identity/trust-chains", body=body)

    def digitalIdentity_listVcs(self, userId: str) -> object:
        """GET /api/v1/digital-identity/users/{userId}/verifiable-credentials · operationId: digitalIdentity_listVcs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/digital-identity/users/{userId}/verifiable-credentials", path_params={"userId": userId})

    def digitalIdentity_issueVc(self, body: object) -> object:
        """POST /api/v1/digital-identity/verifiable-credentials · operationId: digitalIdentity_issueVc · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-identity/verifiable-credentials", body=body)

    def digitalIdentity_revokeVc(self, id: str, body: object) -> object:
        """POST /api/v1/digital-identity/verifiable-credentials/{id}/revoke · operationId: digitalIdentity_revokeVc · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-identity/verifiable-credentials/{id}/revoke", path_params={"id": id}, body=body)

    def digitalIdentity_upsertWallet(self, body: object) -> object:
        """POST /api/v1/digital-identity/wallets · operationId: digitalIdentity_upsertWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-identity/wallets", body=body)

    def digitalTwinPlatform_listNetworks(self) -> object:
        """GET /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_listNetworks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/digital-twin-platform/networks")

    def digitalTwinPlatform_createNetwork(self, body: object) -> object:
        """POST /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_createNetwork · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin-platform/networks", body=body)

    def digitalTwinPlatform_updateHealth(self, id: str, body: object) -> object:
        """POST /api/v1/digital-twin-platform/networks/{id}/health · operationId: digitalTwinPlatform_updateHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin-platform/networks/{id}/health", path_params={"id": id}, body=body)

    def digitalTwinPlatform_listReplays(self) -> object:
        """GET /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_listReplays · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/digital-twin-platform/replays")

    def digitalTwinPlatform_createReplay(self, body: object) -> object:
        """POST /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_createReplay · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin-platform/replays", body=body)

    def digitalTwin_listAssets(self) -> object:
        """GET /api/v1/digital-twin/assets · operationId: digitalTwin_listAssets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/digital-twin/assets")

    def digitalTwin_createAsset(self, body: object) -> object:
        """POST /api/v1/digital-twin/assets · operationId: digitalTwin_createAsset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin/assets", body=body)

    def digitalTwin_recordEvent(self, id: str, body: object) -> object:
        """POST /api/v1/digital-twin/assets/{id}/events · operationId: digitalTwin_recordEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin/assets/{id}/events", path_params={"id": id}, body=body)

    def digitalTwin_recordMetric(self, id: str, body: object) -> object:
        """POST /api/v1/digital-twin/assets/{id}/metrics · operationId: digitalTwin_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin/assets/{id}/metrics", path_params={"id": id}, body=body)

    def digitalTwin_simulate(self, id: str, body: object) -> object:
        """POST /api/v1/digital-twin/assets/{id}/simulate · operationId: digitalTwin_simulate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/digital-twin/assets/{id}/simulate", path_params={"id": id}, body=body)

    def discoveryAdmin_recomputeHandler(self, body: object) -> object:
        """POST /api/v1/discovery/recompute · operationId: discoveryAdmin_recomputeHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/discovery/recompute", body=body)

    def dispute_listDisputes(self) -> object:
        """GET /api/v1/disputes · operationId: dispute_listDisputes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/disputes")

    def dispute_openDispute(self, body: object) -> object:
        """POST /api/v1/disputes · operationId: dispute_openDispute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/disputes", body=body)

    def dispute_resolveDispute(self, id: str, body: object) -> object:
        """PUT /api/v1/disputes/{id}/resolve · operationId: dispute_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/disputes/{id}/resolve", path_params={"id": id}, body=body)

    def documentationArchitecture_addPage(self, body: object) -> object:
        """POST /api/v1/documentation/pages · operationId: documentationArchitecture_addPage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/documentation/pages", body=body)

    def documentationArchitecture_listVolumes(self) -> object:
        """GET /api/v1/documentation/volumes · operationId: documentationArchitecture_listVolumes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/documentation/volumes")

    def documentationArchitecture_createVolume(self, body: object) -> object:
        """POST /api/v1/documentation/volumes · operationId: documentationArchitecture_createVolume · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/documentation/volumes", body=body)

    def documentationArchitecture_listPages(self, volumeId: str) -> object:
        """GET /api/v1/documentation/volumes/{volumeId}/pages · operationId: documentationArchitecture_listPages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/documentation/volumes/{volumeId}/pages", path_params={"volumeId": volumeId})

    def ecosystem_listApps(self) -> object:
        """GET /api/v1/ecosystem/apps · operationId: ecosystem_listApps · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ecosystem/apps")

    def ecosystem_createApp(self, body: object) -> object:
        """POST /api/v1/ecosystem/apps · operationId: ecosystem_createApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ecosystem/apps", body=body)

    def ecosystem_installApp(self, id: str, body: object) -> object:
        """POST /api/v1/ecosystem/apps/{id}/install · operationId: ecosystem_installApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ecosystem/apps/{id}/install", path_params={"id": id}, body=body)

    def ecosystem_listRules(self) -> object:
        """GET /api/v1/ecosystem/rules · operationId: ecosystem_listRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ecosystem/rules")

    def ecosystem_createRule(self, body: object) -> object:
        """POST /api/v1/ecosystem/rules · operationId: ecosystem_createRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ecosystem/rules", body=body)

    def ecosystem_listTenants(self) -> object:
        """GET /api/v1/ecosystem/tenants · operationId: ecosystem_listTenants · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ecosystem/tenants")

    def ecosystem_createTenant(self, body: object) -> object:
        """POST /api/v1/ecosystem/tenants · operationId: ecosystem_createTenant · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ecosystem/tenants", body=body)

    def ecosystem_updateTenantPlan(self, id: str, body: object) -> object:
        """PUT /api/v1/ecosystem/tenants/{id}/plan · operationId: ecosystem_updateTenantPlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ecosystem/tenants/{id}/plan", path_params={"id": id}, body=body)

    def ecosystem_listThemes(self) -> object:
        """GET /api/v1/ecosystem/themes · operationId: ecosystem_listThemes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ecosystem/themes")

    def ecosystem_createTheme(self, body: object) -> object:
        """POST /api/v1/ecosystem/themes · operationId: ecosystem_createTheme · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ecosystem/themes", body=body)

    def ecosystem_activateTheme(self, id: str, body: object) -> object:
        """PUT /api/v1/ecosystem/themes/{id}/activate · operationId: ecosystem_activateTheme · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ecosystem/themes/{id}/activate", path_params={"id": id}, body=body)

    def edgeOffline_upsertCache(self, body: object) -> object:
        """POST /api/v1/edge/cache · operationId: edgeOffline_upsertCache · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/edge/cache", body=body)

    def edgeOffline_openConflict(self, body: object) -> object:
        """POST /api/v1/edge/conflicts · operationId: edgeOffline_openConflict · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/edge/conflicts", body=body)

    def edgeOffline_resolveConflict(self, id: str, body: object) -> object:
        """POST /api/v1/edge/conflicts/{id}/resolve · operationId: edgeOffline_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/edge/conflicts/{id}/resolve", path_params={"id": id}, body=body)

    def edgeOffline_listDevices(self) -> object:
        """GET /api/v1/edge/devices · operationId: edgeOffline_listDevices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/edge/devices")

    def edgeOffline_registerDevice(self, body: object) -> object:
        """POST /api/v1/edge/devices · operationId: edgeOffline_registerDevice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/edge/devices", body=body)

    def edgeOffline_listQueue(self) -> object:
        """GET /api/v1/edge/queue · operationId: edgeOffline_listQueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/edge/queue")

    def edgeOffline_enqueue(self, body: object) -> object:
        """POST /api/v1/edge/queue · operationId: edgeOffline_enqueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/edge/queue", body=body)

    def edgeOffline_markSynced(self, id: str, body: object) -> object:
        """POST /api/v1/edge/queue/{id}/synced · operationId: edgeOffline_markSynced · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/edge/queue/{id}/synced", path_params={"id": id}, body=body)

    def engineeringBlueprint_listStandards(self) -> object:
        """GET /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_listStandards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/engineering-blueprint/standards")

    def engineeringBlueprint_createStandard(self, body: object) -> object:
        """POST /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_createStandard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/engineering-blueprint/standards", body=body)

    def enterpriseAsset_listAssets(self) -> object:
        """GET /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_listAssets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise-assets/assets")

    def enterpriseAsset_createAsset(self, body: object) -> object:
        """POST /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_createAsset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise-assets/assets", body=body)

    def enterpriseAsset_assignAsset(self, id: str, body: object) -> object:
        """POST /api/v1/enterprise-assets/assets/{id}/assign · operationId: enterpriseAsset_assignAsset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise-assets/assets/{id}/assign", path_params={"id": id}, body=body)

    def enterpriseAsset_conductAudit(self, body: object) -> object:
        """POST /api/v1/enterprise-assets/audits · operationId: enterpriseAsset_conductAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise-assets/audits", body=body)

    def enterpriseAsset_recordDepreciation(self, body: object) -> object:
        """POST /api/v1/enterprise-assets/depreciation · operationId: enterpriseAsset_recordDepreciation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise-assets/depreciation", body=body)

    def enterpriseAsset_listMaintenance(self) -> object:
        """GET /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_listMaintenance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise-assets/maintenance")

    def enterpriseAsset_scheduleMaintenance(self, body: object) -> object:
        """POST /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_scheduleMaintenance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise-assets/maintenance", body=body)

    def enterprisePlatform_listModels(self) -> object:
        """GET /api/v1/enterprise/ai-models · operationId: enterprisePlatform_listModels · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/ai-models")

    def enterprisePlatform_createModel(self, body: object) -> object:
        """POST /api/v1/enterprise/ai-models · operationId: enterprisePlatform_createModel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise/ai-models", body=body)

    def enterprisePlatform_deployModel(self, id: str, body: object) -> object:
        """PUT /api/v1/enterprise/ai-models/{id}/deploy · operationId: enterprisePlatform_deployModel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/enterprise/ai-models/{id}/deploy", path_params={"id": id}, body=body)

    def enterprisePlatform_retireModel(self, id: str, body: object) -> object:
        """PUT /api/v1/enterprise/ai-models/{id}/retire · operationId: enterprisePlatform_retireModel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/enterprise/ai-models/{id}/retire", path_params={"id": id}, body=body)

    def enterprisePlatform_listPrompts(self, modelId: str) -> object:
        """GET /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_listPrompts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/ai-models/{modelId}/prompts", path_params={"modelId": modelId})

    def enterprisePlatform_createPrompt(self, modelId: str, body: object) -> object:
        """POST /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_createPrompt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise/ai-models/{modelId}/prompts", path_params={"modelId": modelId}, body=body)

    def enterprisePlatform_customer360(self) -> object:
        """GET /api/v1/enterprise/crm/customer-360 · operationId: enterprisePlatform_customer360 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/crm/customer-360")

    def enterprisePlatform_customer360_2(self, userId: str) -> object:
        """GET /api/v1/enterprise/crm/customer-360/{userId} · operationId: enterprisePlatform_customer360_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/crm/customer-360/{userId}", path_params={"userId": userId})

    def enterprisePlatform_listSegments(self) -> object:
        """GET /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_listSegments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/crm/segments")

    def enterprisePlatform_createSegment(self, body: object) -> object:
        """POST /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_createSegment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise/crm/segments", body=body)

    def enterprisePlatform_listDocs(self) -> object:
        """GET /api/v1/enterprise/documents · operationId: enterprisePlatform_listDocs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/documents")

    def enterprisePlatform_uploadDoc(self, body: object) -> object:
        """POST /api/v1/enterprise/documents · operationId: enterprisePlatform_uploadDoc · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise/documents", body=body)

    def enterprisePlatform_getDoc(self, id: str) -> object:
        """GET /api/v1/enterprise/documents/{id} · operationId: enterprisePlatform_getDoc · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/documents/{id}", path_params={"id": id})

    def enterprisePlatform_listElevations(self) -> object:
        """GET /api/v1/enterprise/elevations · operationId: enterprisePlatform_listElevations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/elevations")

    def enterprisePlatform_requestElevation(self, body: object) -> object:
        """POST /api/v1/enterprise/elevations · operationId: enterprisePlatform_requestElevation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise/elevations", body=body)

    def enterprisePlatform_decideElevation(self, id: str, body: object) -> object:
        """PUT /api/v1/enterprise/elevations/{id}/decide · operationId: enterprisePlatform_decideElevation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/enterprise/elevations/{id}/decide", path_params={"id": id}, body=body)

    def enterprisePlatform_listAbacPolicies(self) -> object:
        """GET /api/v1/enterprise/iam/abac-policies · operationId: enterprisePlatform_listAbacPolicies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/iam/abac-policies")

    def enterprisePlatform_listSso(self) -> object:
        """GET /api/v1/enterprise/sso · operationId: enterprisePlatform_listSso · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/enterprise/sso")

    def enterprisePlatform_upsertSso(self, body: object) -> object:
        """POST /api/v1/enterprise/sso · operationId: enterprisePlatform_upsertSso · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/enterprise/sso", body=body)

    def enterprisePlatform_toggleSso(self, provider: str, body: object) -> object:
        """PUT /api/v1/enterprise/sso/{provider} · operationId: enterprisePlatform_toggleSso · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/enterprise/sso/{provider}", path_params={"provider": provider}, body=body)

    def erpIntegration_resolveConflict(self, conflictId: str, body: object) -> object:
        """POST /api/v1/erp/conflicts/{conflictId}/resolve · operationId: erpIntegration_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/erp/conflicts/{conflictId}/resolve", path_params={"conflictId": conflictId}, body=body)

    def erpIntegration_listIntegrations(self) -> object:
        """GET /api/v1/erp/integrations · operationId: erpIntegration_listIntegrations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/erp/integrations")

    def erpIntegration_createIntegration(self, body: object) -> object:
        """POST /api/v1/erp/integrations · operationId: erpIntegration_createIntegration · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/erp/integrations", body=body)

    def erpIntegration_listConflicts(self, id: str) -> object:
        """GET /api/v1/erp/integrations/{id}/conflicts · operationId: erpIntegration_listConflicts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/erp/integrations/{id}/conflicts", path_params={"id": id})

    def erpIntegration_createMapping(self, id: str, body: object) -> object:
        """POST /api/v1/erp/integrations/{id}/mapping-rules · operationId: erpIntegration_createMapping · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/erp/integrations/{id}/mapping-rules", path_params={"id": id}, body=body)

    def erpIntegration_listSyncLogs(self, id: str) -> object:
        """GET /api/v1/erp/integrations/{id}/sync-logs · operationId: erpIntegration_listSyncLogs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/erp/integrations/{id}/sync-logs", path_params={"id": id})

    def escrow_listEscrow(self) -> object:
        """GET /api/v1/escrow · operationId: escrow_listEscrow · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/escrow")

    def escrow_freezeEscrow(self, id: str, body: object) -> object:
        """POST /api/v1/escrow/{id}/freeze · operationId: escrow_freezeEscrow · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/escrow/{id}/freeze", path_params={"id": id}, body=body)

    def escrow_refundEscrow(self, id: str, body: object) -> object:
        """POST /api/v1/escrow/{id}/refund · operationId: escrow_refundEscrow · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/escrow/{id}/refund", path_params={"id": id}, body=body)

    def escrow_releaseEscrow(self, id: str, body: object) -> object:
        """POST /api/v1/escrow/{id}/release · operationId: escrow_releaseEscrow · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/escrow/{id}/release", path_params={"id": id}, body=body)

    def escrow_unfreezeEscrow(self, id: str, body: object) -> object:
        """POST /api/v1/escrow/{id}/unfreeze · operationId: escrow_unfreezeEscrow · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/escrow/{id}/unfreeze", path_params={"id": id}, body=body)

    def escrow_getEscrowStats(self) -> object:
        """GET /api/v1/escrow/stats · operationId: escrow_getEscrowStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/escrow/stats")

    def esgIntelligence_listCarbon(self) -> object:
        """GET /api/v1/esg/carbon · operationId: esgIntelligence_listCarbon · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/esg/carbon")

    def esgIntelligence_recordCarbon(self, body: object) -> object:
        """POST /api/v1/esg/carbon · operationId: esgIntelligence_recordCarbon · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/esg/carbon", body=body)

    def esgIntelligence_createGoal(self, body: object) -> object:
        """POST /api/v1/esg/carbon-goals · operationId: esgIntelligence_createGoal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/esg/carbon-goals", body=body)

    def esgIntelligence_recordMetric(self, body: object) -> object:
        """POST /api/v1/esg/metrics · operationId: esgIntelligence_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/esg/metrics", body=body)

    def esgIntelligence_listReports(self) -> object:
        """GET /api/v1/esg/reports · operationId: esgIntelligence_listReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/esg/reports")

    def esgIntelligence_upsertReport(self, body: object) -> object:
        """POST /api/v1/esg/reports · operationId: esgIntelligence_upsertReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/esg/reports", body=body)

    def event_listEvents(self) -> object:
        """GET /api/v1/events · operationId: event_listEvents · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/events")

    def event_createEvent(self, body: object) -> object:
        """POST /api/v1/events · operationId: event_createEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events", body=body)

    def event_getEvent(self, id: str) -> object:
        """GET /api/v1/events/{id} · operationId: event_getEvent · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/events/{id}", path_params={"id": id})

    def event_updateEvent(self, id: str, body: object) -> object:
        """PUT /api/v1/events/{id} · operationId: event_updateEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/events/{id}", path_params={"id": id}, body=body)

    def event_publishEvent(self, id: str, body: object) -> object:
        """POST /api/v1/events/{id}/publish · operationId: event_publishEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/{id}/publish", path_params={"id": id}, body=body)

    def event_purchaseTickets(self, id: str, body: object) -> object:
        """POST /api/v1/events/{id}/purchase · operationId: event_purchaseTickets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/{id}/purchase", path_params={"id": id}, body=body)

    def event_createTicketType(self, id: str, body: object) -> object:
        """POST /api/v1/events/{id}/tickets · operationId: event_createTicketType · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/{id}/tickets", path_params={"id": id}, body=body)

    def event_joinWaitlist(self, id: str, body: object) -> object:
        """POST /api/v1/events/{id}/waitlist · operationId: event_joinWaitlist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/{id}/waitlist", path_params={"id": id}, body=body)

    def event_leaveWaitlist(self, id: str) -> object:
        """DELETE /api/v1/events/{id}/waitlist · operationId: event_leaveWaitlist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/events/{id}/waitlist", path_params={"id": id})

    def event_adminListEvents(self) -> object:
        """GET /api/v1/events/admin/all · operationId: event_adminListEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/events/admin/all")

    def event_get_admin_ticket_cleanup(self) -> object:
        """GET /api/v1/events/admin/ticket-cleanup · operationId: event_get_admin_ticket_cleanup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/events/admin/ticket-cleanup")

    def event_post_admin_ticket_cleanup_id_override(self, id: str, body: object) -> object:
        """POST /api/v1/events/admin/ticket-cleanup/{id}/override · operationId: event_post_admin_ticket_cleanup_id_override · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/admin/ticket-cleanup/{id}/override", path_params={"id": id}, body=body)

    def event_get_admin_ticket_cleanup_summary(self) -> object:
        """GET /api/v1/events/admin/ticket-cleanup/summary · operationId: event_get_admin_ticket_cleanup_summary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/events/admin/ticket-cleanup/summary")

    def event_checkIn(self, body: object) -> object:
        """POST /api/v1/events/check-in/scan · operationId: event_checkIn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/check-in/scan", body=body)

    def event_uploadEventCoverImage(self, body: object) -> object:
        """POST /api/v1/events/media · operationId: event_uploadEventCoverImage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/events/media", body=body)

    def event_myTickets(self) -> object:
        """GET /api/v1/events/my/tickets · operationId: event_myTickets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/events/my/tickets")

    def event_updateTicketType(self, id: str, body: object) -> object:
        """PUT /api/v1/events/tickets/{id} · operationId: event_updateTicketType · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/events/tickets/{id}", path_params={"id": id}, body=body)

    def event_vendorEvents(self) -> object:
        """GET /api/v1/events/vendor/my · operationId: event_vendorEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/events/vendor/my")

    def experimentation_listExperiments(self) -> object:
        """GET /api/v1/experiments/experiments · operationId: experimentation_listExperiments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/experiments/experiments")

    def experimentation_createExperiment(self, body: object) -> object:
        """POST /api/v1/experiments/experiments · operationId: experimentation_createExperiment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/experiments/experiments", body=body)

    def experimentation_updateStatus(self, id: str, body: object) -> object:
        """PATCH /api/v1/experiments/experiments/{id}/status · operationId: experimentation_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/experiments/experiments/{id}/status", path_params={"id": id}, body=body)

    def experimentation_recordMetric(self, body: object) -> object:
        """POST /api/v1/experiments/metrics · operationId: experimentation_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/experiments/metrics", body=body)

    def experimentation_addVariant(self, body: object) -> object:
        """POST /api/v1/experiments/variants · operationId: experimentation_addVariant · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/experiments/variants", body=body)

    def externalGiftCardPayment_listAttempts(self) -> object:
        """GET /api/v1/external-gift-card-payments/attempts · operationId: externalGiftCardPayment_listAttempts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-card-payments/attempts")

    def externalGiftCardPayment_listChargebacks(self) -> object:
        """GET /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_listChargebacks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-card-payments/chargebacks")

    def externalGiftCardPayment_openChargeback(self, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_openChargeback · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/chargebacks", body=body)

    def externalGiftCardPayment_resolveChargeback(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/chargebacks/{id}/resolve · operationId: externalGiftCardPayment_resolveChargeback · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/chargebacks/{id}/resolve", path_params={"id": id}, body=body)

    def externalGiftCardPayment_updateOnboarding(self, body: object) -> object:
        """PATCH /api/v1/external-gift-card-payments/onboarding · operationId: externalGiftCardPayment_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/external-gift-card-payments/onboarding", body=body)

    def externalGiftCardPayment_listPayments(self) -> object:
        """GET /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_listPayments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-card-payments/payments")

    def externalGiftCardPayment_createPayment(self, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_createPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/payments", body=body)

    def externalGiftCardPayment_getPayment(self, id: str) -> object:
        """GET /api/v1/external-gift-card-payments/payments/{id} · operationId: externalGiftCardPayment_getPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-card-payments/payments/{id}", path_params={"id": id})

    def externalGiftCardPayment_authorizePayment(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/payments/{id}/authorize · operationId: externalGiftCardPayment_authorizePayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/authorize", path_params={"id": id}, body=body)

    def externalGiftCardPayment_cancelPayment(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/payments/{id}/cancel · operationId: externalGiftCardPayment_cancelPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/cancel", path_params={"id": id}, body=body)

    def externalGiftCardPayment_capturePayment(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/payments/{id}/capture · operationId: externalGiftCardPayment_capturePayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/capture", path_params={"id": id}, body=body)

    def externalGiftCardPayment_refundPayment(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/payments/{id}/refunds · operationId: externalGiftCardPayment_refundPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/refunds", path_params={"id": id}, body=body)

    def externalGiftCardPayment_verifyCard(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/payments/{id}/verify · operationId: externalGiftCardPayment_verifyCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/verify", path_params={"id": id}, body=body)

    def externalGiftCardPayment_listSchedules(self) -> object:
        """GET /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_listSchedules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-card-payments/settlement-schedules")

    def externalGiftCardPayment_upsertSchedule(self, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_upsertSchedule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/settlement-schedules", body=body)

    def externalGiftCardPayment_listSettlements(self) -> object:
        """GET /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_listSettlements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-card-payments/settlements")

    def externalGiftCardPayment_createSettlement(self, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_createSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/settlements", body=body)

    def externalGiftCardPayment_holdSettlement(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/settlements/{id}/hold · operationId: externalGiftCardPayment_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/hold", path_params={"id": id}, body=body)

    def externalGiftCardPayment_releaseSettlement(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/settlements/{id}/release · operationId: externalGiftCardPayment_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/release", path_params={"id": id}, body=body)

    def externalGiftCardPayment_settleSettlement(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-card-payments/settlements/{id}/settle · operationId: externalGiftCardPayment_settleSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/settle", path_params={"id": id}, body=body)

    def externalGiftCardMarketplace_adminMonitoring(self) -> object:
        """GET /api/v1/external-gift-cards/admin/monitoring · operationId: externalGiftCardMarketplace_adminMonitoring · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/admin/monitoring")

    def externalGiftCardMarketplace_adminOrders(self) -> object:
        """GET /api/v1/external-gift-cards/admin/orders · operationId: externalGiftCardMarketplace_adminOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/admin/orders")

    def externalGiftCardMarketplace_adminPricing(self) -> object:
        """GET /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminPricing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/admin/pricing")

    def externalGiftCardMarketplace_adminUpsertPricing(self, body: object) -> object:
        """POST /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminUpsertPricing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/admin/pricing", body=body)

    def externalGiftCardMarketplace_adminProviders(self) -> object:
        """GET /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/admin/providers")

    def externalGiftCardMarketplace_adminUpsertProvider(self, body: object) -> object:
        """POST /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/admin/providers", body=body)

    def externalGiftCardMarketplace_adminProviderCommercialApproval(self, id: str, body: object) -> object:
        """PUT /api/v1/external-gift-cards/admin/providers/{id}/commercial-approval · operationId: externalGiftCardMarketplace_adminProviderCommercialApproval · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/external-gift-cards/admin/providers/{id}/commercial-approval", path_params={"id": id}, body=body)

    def externalGiftCardMarketplace_adminProviderCredentials(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-cards/admin/providers/{id}/credentials · operationId: externalGiftCardMarketplace_adminProviderCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/credentials", path_params={"id": id}, body=body)

    def externalGiftCardMarketplace_adminSyncCatalog(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-cards/admin/providers/{id}/sync · operationId: externalGiftCardMarketplace_adminSyncCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/sync", path_params={"id": id}, body=body)

    def externalGiftCardMarketplace_adminTestConnection(self, id: str, body: object) -> object:
        """POST /api/v1/external-gift-cards/admin/providers/{id}/test-connection · operationId: externalGiftCardMarketplace_adminTestConnection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/test-connection", path_params={"id": id}, body=body)

    def externalGiftCardMarketplace_adminSyncs(self) -> object:
        """GET /api/v1/external-gift-cards/admin/syncs · operationId: externalGiftCardMarketplace_adminSyncs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/admin/syncs")

    def externalGiftCardMarketplace_listBrands(self) -> object:
        """GET /api/v1/external-gift-cards/brands · operationId: externalGiftCardMarketplace_listBrands · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/brands")

    def externalGiftCardMarketplace_listCatalog(self) -> object:
        """GET /api/v1/external-gift-cards/catalog · operationId: externalGiftCardMarketplace_listCatalog · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/catalog")

    def externalGiftCardMarketplace_facets(self) -> object:
        """GET /api/v1/external-gift-cards/facets · operationId: externalGiftCardMarketplace_facets · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/facets")

    def externalGiftCardMarketplace_myGiftCards(self) -> object:
        """GET /api/v1/external-gift-cards/my-gift-cards · operationId: externalGiftCardMarketplace_myGiftCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/my-gift-cards")

    def externalGiftCardMarketplace_createOrder(self, body: object) -> object:
        """POST /api/v1/external-gift-cards/orders · operationId: externalGiftCardMarketplace_createOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/orders", body=body)

    def externalGiftCardMarketplace_getOrder(self, orderRef: str) -> object:
        """GET /api/v1/external-gift-cards/orders/{orderRef} · operationId: externalGiftCardMarketplace_getOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/orders/{orderRef}", path_params={"orderRef": orderRef})

    def externalGiftCardMarketplace_getProduct(self, id: str) -> object:
        """GET /api/v1/external-gift-cards/products/{id} · operationId: externalGiftCardMarketplace_getProduct · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/products/{id}", path_params={"id": id})

    def externalGiftCardMarketplace_quote(self, id: str) -> object:
        """GET /api/v1/external-gift-cards/products/{id}/quote · operationId: externalGiftCardMarketplace_quote · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/external-gift-cards/products/{id}/quote", path_params={"id": id})

    def externalGiftCardMarketplace_webhook(self, provider: str, body: object) -> object:
        """POST /api/v1/external-gift-cards/webhooks/{provider} · operationId: externalGiftCardMarketplace_webhook · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/external-gift-cards/webhooks/{provider}", path_params={"provider": provider}, body=body)

    def featureFlag_resolveFlags(self) -> object:
        """GET /api/v1/feature-flags · operationId: featureFlag_resolveFlags · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/feature-flags")

    def featureFlag_listFlags(self) -> object:
        """GET /api/v1/feature-flags/admin · operationId: featureFlag_listFlags · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/feature-flags/admin")

    def featureFlag_upsertFlag(self, body: object) -> object:
        """POST /api/v1/feature-flags/admin · operationId: featureFlag_upsertFlag · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-flags/admin", body=body)

    def featureFlag_deleteFlag(self, key: str) -> object:
        """DELETE /api/v1/feature-flags/admin/{key} · operationId: featureFlag_deleteFlag · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/feature-flags/admin/{key}", path_params={"key": key})

    def featureManagement_createAccessibilityAudit(self, body: object) -> object:
        """POST /api/v1/feature-management/accessibility-audits · operationId: featureManagement_createAccessibilityAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-management/accessibility-audits", body=body)

    def featureManagement_listKillSwitches(self) -> object:
        """GET /api/v1/feature-management/kill-switches · operationId: featureManagement_listKillSwitches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/feature-management/kill-switches")

    def featureManagement_killSwitch(self, body: object) -> object:
        """POST /api/v1/feature-management/kill-switches · operationId: featureManagement_killSwitch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-management/kill-switches", body=body)

    def featureManagement_createRollout(self, body: object) -> object:
        """POST /api/v1/feature-management/rollouts · operationId: featureManagement_createRollout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-management/rollouts", body=body)

    def featureManagement_completeRollout(self, id: str, body: object) -> object:
        """POST /api/v1/feature-management/rollouts/{id}/complete · operationId: featureManagement_completeRollout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-management/rollouts/{id}/complete", path_params={"id": id}, body=body)

    def featureManagement_startRollout(self, id: str, body: object) -> object:
        """POST /api/v1/feature-management/rollouts/{id}/start · operationId: featureManagement_startRollout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-management/rollouts/{id}/start", path_params={"id": id}, body=body)

    def featureManagement_carbonFootprint(self, body: object) -> object:
        """POST /api/v1/feature-management/sustainability/carbon-footprint · operationId: featureManagement_carbonFootprint · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/feature-management/sustainability/carbon-footprint", body=body)

    def featureManagement_sustainabilityMetrics(self) -> object:
        """GET /api/v1/feature-management/sustainability/metrics · operationId: featureManagement_sustainabilityMetrics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/feature-management/sustainability/metrics")

    def financialCrime_monitor(self, body: object) -> object:
        """POST /api/v1/financial-crime/aml-monitoring · operationId: financialCrime_monitor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/financial-crime/aml-monitoring", body=body)

    def financialCrime_listChecks(self) -> object:
        """GET /api/v1/financial-crime/checks · operationId: financialCrime_listChecks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/financial-crime/checks")

    def financialCrime_createCheck(self, body: object) -> object:
        """POST /api/v1/financial-crime/checks · operationId: financialCrime_createCheck · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/financial-crime/checks", body=body)

    def financialEvents_listEvents(self) -> object:
        """GET /api/v1/financial-events · operationId: financialEvents_listEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/financial-events")

    def financialEvents_getEvent(self, id: str) -> object:
        """GET /api/v1/financial-events/{id} · operationId: financialEvents_getEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/financial-events/{id}", path_params={"id": id})

    def financialEvents_replay(self, id: str, body: object) -> object:
        """POST /api/v1/financial-events/{id}/replay · operationId: financialEvents_replay · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/financial-events/{id}/replay", path_params={"id": id}, body=body)

    def financialEvents_consumers(self) -> object:
        """GET /api/v1/financial-events/consumers · operationId: financialEvents_consumers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/financial-events/consumers")

    def financialEvents_dashboard(self) -> object:
        """GET /api/v1/financial-events/dashboard · operationId: financialEvents_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/financial-events/dashboard")

    def finOps_upsertAlert(self, body: object) -> object:
        """POST /api/v1/finops/budget-alerts · operationId: finOps_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/finops/budget-alerts", body=body)

    def finOps_listCosts(self) -> object:
        """GET /api/v1/finops/costs · operationId: finOps_listCosts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/finops/costs")

    def finOps_recordCost(self, body: object) -> object:
        """POST /api/v1/finops/costs · operationId: finOps_recordCost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/finops/costs", body=body)

    def finOps_upsertForecast(self, body: object) -> object:
        """POST /api/v1/finops/forecasts · operationId: finOps_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/finops/forecasts", body=body)

    def flashSale_listFlashSales(self) -> object:
        """GET /api/v1/flash-sales · operationId: flashSale_listFlashSales · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/flash-sales")

    def flashSale_createFlashSale(self, body: object) -> object:
        """POST /api/v1/flash-sales · operationId: flashSale_createFlashSale · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flash-sales", body=body)

    def flashSale_stopFlashSale(self, productId: str) -> object:
        """DELETE /api/v1/flash-sales/{productId} · operationId: flashSale_stopFlashSale · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/flash-sales/{productId}", path_params={"productId": productId})

    def flight_listAirlines(self) -> object:
        """GET /api/v1/flights/airlines · operationId: flight_listAirlines · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/airlines")

    def flight_airlineCoverage(self, airlineCode: str) -> object:
        """GET /api/v1/flights/airlines/{airlineCode}/coverage · operationId: flight_airlineCoverage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/airlines/{airlineCode}/coverage", path_params={"airlineCode": airlineCode})

    def flight_listAirports(self) -> object:
        """GET /api/v1/flights/airports · operationId: flight_listAirports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/airports")

    def flight_listBookings(self) -> object:
        """GET /api/v1/flights/bookings · operationId: flight_listBookings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/bookings")

    def flight_createBooking(self, body: object) -> object:
        """POST /api/v1/flights/bookings · operationId: flight_createBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flights/bookings", body=body)

    def flight_getBooking(self, bookingRef: str) -> object:
        """GET /api/v1/flights/bookings/{bookingRef} · operationId: flight_getBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/bookings/{bookingRef}", path_params={"bookingRef": bookingRef})

    def flight_cancelBooking(self, bookingRef: str, body: object) -> object:
        """POST /api/v1/flights/bookings/{bookingRef}/cancel · operationId: flight_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flights/bookings/{bookingRef}/cancel", path_params={"bookingRef": bookingRef}, body=body)

    def flight_confirmPayment(self, bookingRef: str, body: object) -> object:
        """POST /api/v1/flights/bookings/{bookingRef}/confirm-payment · operationId: flight_confirmPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flights/bookings/{bookingRef}/confirm-payment", path_params={"bookingRef": bookingRef}, body=body)

    def flight_initiatePayment(self, bookingRef: str, body: object) -> object:
        """POST /api/v1/flights/bookings/{bookingRef}/pay · operationId: flight_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flights/bookings/{bookingRef}/pay", path_params={"bookingRef": bookingRef}, body=body)

    def flight_createRequest(self, bookingRef: str, body: object) -> object:
        """POST /api/v1/flights/bookings/{bookingRef}/requests · operationId: flight_createRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flights/bookings/{bookingRef}/requests", path_params={"bookingRef": bookingRef}, body=body)

    def flight_downloadTicket(self, bookingRef: str) -> object:
        """GET /api/v1/flights/bookings/{bookingRef}/ticket.pdf · operationId: flight_downloadTicket · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/bookings/{bookingRef}/ticket.pdf", path_params={"bookingRef": bookingRef})

    def flight_getOffer(self, offerRef: str) -> object:
        """GET /api/v1/flights/offers/{offerRef} · operationId: flight_getOffer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/offers/{offerRef}", path_params={"offerRef": offerRef})

    def flight_listRequests(self) -> object:
        """GET /api/v1/flights/requests · operationId: flight_listRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/flights/requests")

    def flight_search(self, body: object) -> object:
        """POST /api/v1/flights/search · operationId: flight_search · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/flights/search", body=body)

    def food_createDish(self, body: object) -> object:
        """POST /api/v1/food/dishes · operationId: food_createDish · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/food/dishes", body=body)

    def food_listKitchenQueue(self) -> object:
        """GET /api/v1/food/kitchen · operationId: food_listKitchenQueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/food/kitchen")

    def food_advanceKitchenOrder(self, orderId: str, body: object) -> object:
        """PUT /api/v1/food/kitchen/{orderId}/advance · operationId: food_advanceKitchenOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/food/kitchen/{orderId}/advance", path_params={"orderId": orderId}, body=body)

    def food_createMenuCategory(self, body: object) -> object:
        """POST /api/v1/food/menu-categories · operationId: food_createMenuCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/food/menu-categories", body=body)

    def food_listMyMenus(self) -> object:
        """GET /api/v1/food/menus · operationId: food_listMyMenus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/food/menus")

    def food_createMenu(self, body: object) -> object:
        """POST /api/v1/food/menus · operationId: food_createMenu · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/food/menus", body=body)

    def food_listFoodVendors(self) -> object:
        """GET /api/v1/food/vendors · operationId: food_listFoodVendors · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/food/vendors")

    def food_getVendorMenu(self, vendorId: str) -> object:
        """GET /api/v1/food/vendors/{vendorId}/menu · operationId: food_getVendorMenu · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/food/vendors/{vendorId}/menu", path_params={"vendorId": vendorId})

    def food_getFoodVendorProfile(self, vendorId: str) -> object:
        """GET /api/v1/food/vendors/{vendorId}/profile · operationId: food_getFoodVendorProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/food/vendors/{vendorId}/profile", path_params={"vendorId": vendorId})

    def food_createFoodRequest(self, vendorId: str, body: object) -> object:
        """POST /api/v1/food/vendors/{vendorId}/requests · operationId: food_createFoodRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/food/vendors/{vendorId}/requests", path_params={"vendorId": vendorId}, body=body)

    def formsBuilder_createFromTemplate(self, body: object) -> object:
        """POST /api/v1/forms-builder/forms/from-template · operationId: formsBuilder_createFromTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/forms-builder/forms/from-template", body=body)

    def formsBuilder_listTemplates(self) -> object:
        """GET /api/v1/forms-builder/templates · operationId: formsBuilder_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/forms-builder/templates")

    def formsBuilder_createTemplate(self, body: object) -> object:
        """POST /api/v1/forms-builder/templates · operationId: formsBuilder_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/forms-builder/templates", body=body)

    def forum_listCategories(self) -> object:
        """GET /api/v1/forum/categories · operationId: forum_listCategories · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/forum/categories")

    def forum_createCategory(self, body: object) -> object:
        """POST /api/v1/forum/categories · operationId: forum_createCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/forum/categories", body=body)

    def forum_listTopics(self) -> object:
        """GET /api/v1/forum/topics · operationId: forum_listTopics · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/forum/topics")

    def forum_createTopic(self, body: object) -> object:
        """POST /api/v1/forum/topics · operationId: forum_createTopic · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/forum/topics", body=body)

    def forum_getTopic(self, id: str) -> object:
        """GET /api/v1/forum/topics/{id} · operationId: forum_getTopic · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/forum/topics/{id}", path_params={"id": id})

    def forum_listPosts(self, topicId: str) -> object:
        """GET /api/v1/forum/topics/{topicId}/posts · operationId: forum_listPosts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/forum/topics/{topicId}/posts", path_params={"topicId": topicId})

    def forum_createPost(self, topicId: str, body: object) -> object:
        """POST /api/v1/forum/topics/{topicId}/posts · operationId: forum_createPost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/forum/topics/{topicId}/posts", path_params={"topicId": topicId}, body=body)

    def fraud_listFraudAlerts(self) -> object:
        """GET /api/v1/fraud · operationId: fraud_listFraudAlerts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fraud")

    def fraud_resolveFraudAlert(self, id: str, body: object) -> object:
        """POST /api/v1/fraud/{id}/resolve · operationId: fraud_resolveFraudAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/fraud/{id}/resolve", path_params={"id": id}, body=body)

    def fraud_getAtRiskUsers(self) -> object:
        """GET /api/v1/fraud/dashboard/at-risk · operationId: fraud_getAtRiskUsers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fraud/dashboard/at-risk")

    def fraud_getFraudBreakdown(self) -> object:
        """GET /api/v1/fraud/dashboard/breakdown · operationId: fraud_getFraudBreakdown · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fraud/dashboard/breakdown")

    def fraud_getFraudTrend(self) -> object:
        """GET /api/v1/fraud/dashboard/trend · operationId: fraud_getFraudTrend · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fraud/dashboard/trend")

    def fraud_updateFraudRule(self, id: str, body: object) -> object:
        """PUT /api/v1/fraud/rules/{id} · operationId: fraud_updateFraudRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/fraud/rules/{id}", path_params={"id": id}, body=body)

    def fraud_scoreFraud(self, body: object) -> object:
        """POST /api/v1/fraud/score · operationId: fraud_scoreFraud · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/fraud/score", body=body)

    def fraud_getFraudStats(self) -> object:
        """GET /api/v1/fraud/stats · operationId: fraud_getFraudStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fraud/stats")

    def warehouse_listPicks(self) -> object:
        """GET /api/v1/fulfillment/pick-lists · operationId: warehouse_listPicks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fulfillment/pick-lists")

    def warehouse_createPick(self, body: object) -> object:
        """POST /api/v1/fulfillment/pick-lists · operationId: warehouse_createPick · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/fulfillment/pick-lists", body=body)

    def warehouse_advancePick(self, id: str, body: object) -> object:
        """PUT /api/v1/fulfillment/pick-lists/{id} · operationId: warehouse_advancePick · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/fulfillment/pick-lists/{id}", path_params={"id": id}, body=body)

    def warehouse_listStock(self) -> object:
        """GET /api/v1/fulfillment/stock · operationId: warehouse_listStock · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fulfillment/stock")

    def warehouse_upsertStock(self, body: object) -> object:
        """PUT /api/v1/fulfillment/stock · operationId: warehouse_upsertStock · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/fulfillment/stock", body=body)

    def warehouse_listWH(self) -> object:
        """GET /api/v1/fulfillment/warehouses · operationId: warehouse_listWH · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/fulfillment/warehouses")

    def warehouse_createWH(self, body: object) -> object:
        """POST /api/v1/fulfillment/warehouses · operationId: warehouse_createWH · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/fulfillment/warehouses", body=body)

    def giftCardTrading_adminReconcileWithdrawals(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/payouts/reconciliation/run · operationId: giftCardTrading_adminReconcileWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/payouts/reconciliation/run", body=body)

    def giftCardTrading_adminWithdrawals(self) -> object:
        """GET /api/v1/gift-card-trading/admin/payouts/withdrawals · operationId: giftCardTrading_adminWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/payouts/withdrawals")

    def giftCardTrading_adminProducts(self) -> object:
        """GET /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminProducts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/products")

    def giftCardTrading_adminUpsertProduct(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminUpsertProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/products", body=body)

    def giftCardTrading_adminUpsertProduct_2(self, id: str, body: object) -> object:
        """PATCH /api/v1/gift-card-trading/admin/products/{id} · operationId: giftCardTrading_adminUpsertProduct_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/gift-card-trading/admin/products/{id}", path_params={"id": id}, body=body)

    def giftCardTrading_adminProviders(self) -> object:
        """GET /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/providers")

    def giftCardTrading_adminSaveProvider(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminSaveProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/providers", body=body)

    def giftCardTrading_adminSaveProvider_2(self, id: str, body: object) -> object:
        """PATCH /api/v1/gift-card-trading/admin/providers/{id} · operationId: giftCardTrading_adminSaveProvider_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/gift-card-trading/admin/providers/{id}", path_params={"id": id}, body=body)

    def giftCardTrading_adminProviderSecrets(self, id: str, body: object) -> object:
        """PUT /api/v1/gift-card-trading/admin/providers/{id}/secrets · operationId: giftCardTrading_adminProviderSecrets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/gift-card-trading/admin/providers/{id}/secrets", path_params={"id": id}, body=body)

    def giftCardTrading_adminSyncProvider(self, id: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/providers/{id}/sync · operationId: giftCardTrading_adminSyncProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/providers/{id}/sync", path_params={"id": id}, body=body)

    def giftCardTrading_adminTestProvider(self, id: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/providers/{id}/test · operationId: giftCardTrading_adminTestProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/providers/{id}/test", path_params={"id": id}, body=body)

    def giftCardTrading_adminReconciliation(self) -> object:
        """GET /api/v1/gift-card-trading/admin/reconciliation · operationId: giftCardTrading_adminReconciliation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/reconciliation")

    def giftCardTrading_adminReconciliation_2(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/reconciliation/run · operationId: giftCardTrading_adminReconciliation_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/reconciliation/run", body=body)

    def giftCardTrading_adminRedemptions(self) -> object:
        """GET /api/v1/gift-card-trading/admin/redemptions · operationId: giftCardTrading_adminRedemptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/redemptions")

    def giftCardTrading_adminTransition(self, id: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/redemptions/{id}/transition · operationId: giftCardTrading_adminTransition · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/redemptions/{id}/transition", path_params={"id": id}, body=body)

    def giftCardTrading_adminWithdrawalPolicy(self) -> object:
        """GET /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/withdrawal-policy")

    def giftCardTrading_adminSaveWithdrawalPolicy(self, body: object) -> object:
        """PUT /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminSaveWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/gift-card-trading/admin/withdrawal-policy", body=body)

    def giftCardTrading_adminRetryWithdrawal(self, id: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/withdrawals/{id}/retry · operationId: giftCardTrading_adminRetryWithdrawal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/{id}/retry", path_params={"id": id}, body=body)

    def giftCardTrading_adminReviewWithdrawal(self, id: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/withdrawals/{id}/review · operationId: giftCardTrading_adminReviewWithdrawal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/{id}/review", path_params={"id": id}, body=body)

    def giftCardTrading_adminWithdrawalPause(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/withdrawals/pause · operationId: giftCardTrading_adminWithdrawalPause · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/pause", body=body)

    def giftCardTrading_adminProcessWithdrawals(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/admin/withdrawals/process-now · operationId: giftCardTrading_adminProcessWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/process-now", body=body)

    def giftCardTrading_adminWithdrawalQueue(self) -> object:
        """GET /api/v1/gift-card-trading/admin/withdrawals/queue · operationId: giftCardTrading_adminWithdrawalQueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/withdrawals/queue")

    def giftCardTrading_adminWithdrawalSummary(self) -> object:
        """GET /api/v1/gift-card-trading/admin/withdrawals/summary · operationId: giftCardTrading_adminWithdrawalSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/admin/withdrawals/summary")

    def giftCardTrading_myBankAccounts(self) -> object:
        """GET /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_myBankAccounts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/payouts/bank-accounts")

    def giftCardTrading_post_payouts_bank_accounts(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_post_payouts_bank_accounts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/payouts/bank-accounts", body=body)

    def giftCardTrading_banks(self) -> object:
        """GET /api/v1/gift-card-trading/payouts/banks · operationId: giftCardTrading_banks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/payouts/banks")

    def giftCardTrading_myWithdrawability(self) -> object:
        """GET /api/v1/gift-card-trading/payouts/withdrawability · operationId: giftCardTrading_myWithdrawability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/payouts/withdrawability")

    def giftCardTrading_myWithdrawals(self) -> object:
        """GET /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_myWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/payouts/withdrawals")

    def giftCardTrading_post_payouts_withdrawals(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_post_payouts_withdrawals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/payouts/withdrawals", body=body)

    def giftCardTrading_verifyWithdrawal(self, id: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/payouts/withdrawals/{id}/verify · operationId: giftCardTrading_verifyWithdrawal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/payouts/withdrawals/{id}/verify", path_params={"id": id}, body=body)

    def giftCardTrading_products(self) -> object:
        """GET /api/v1/gift-card-trading/products · operationId: giftCardTrading_products · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/products")

    def giftCardTrading_createQuote(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/quotes · operationId: giftCardTrading_createQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/quotes", body=body)

    def giftCardTrading_myRedemptions(self) -> object:
        """GET /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_myRedemptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/redemptions")

    def giftCardTrading_submitRedemption(self, body: object) -> object:
        """POST /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_submitRedemption · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/redemptions", body=body)

    def giftCardTrading_myRedemption(self, id: str) -> object:
        """GET /api/v1/gift-card-trading/redemptions/{id} · operationId: giftCardTrading_myRedemption · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-card-trading/redemptions/{id}", path_params={"id": id})

    def giftCardTrading_payoutWebhook(self, gateway: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/webhooks/payouts/{gateway} · operationId: giftCardTrading_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/webhooks/payouts/{gateway}", path_params={"gateway": gateway}, body=body)

    def giftCardTrading_providerWebhook(self, provider: str, body: object) -> object:
        """POST /api/v1/gift-card-trading/webhooks/providers/{provider} · operationId: giftCardTrading_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-card-trading/webhooks/providers/{provider}", path_params={"provider": provider}, body=body)

    def giftCardPublicApi_issue(self, body: object) -> object:
        """POST /api/v1/gift-cards · operationId: giftCardPublicApi_issue · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards", body=body)

    def giftCardPublicApi_getCard(self, id: str) -> object:
        """GET /api/v1/gift-cards/{id} · operationId: giftCardPublicApi_getCard · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/{id}", path_params={"id": id})

    def giftCardPublicApi_balance(self, id: str) -> object:
        """GET /api/v1/gift-cards/{id}/balance · operationId: giftCardPublicApi_balance · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/{id}/balance", path_params={"id": id})

    def giftCardPublicApi_cancel(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/{id}/cancel · operationId: giftCardPublicApi_cancel · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/{id}/cancel", path_params={"id": id}, body=body)

    def giftCardAdmin_listAttemptsAdmin(self) -> object:
        """GET /api/v1/gift-cards/admin/attempts · operationId: giftCardAdmin_listAttemptsAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/attempts")

    def giftCardAdmin_listBatches(self) -> object:
        """GET /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_listBatches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/batches")

    def giftCardAdmin_createBatch(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_createBatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/batches", body=body)

    def giftCardAdmin_forecastBreakage(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/breakage/forecast · operationId: giftCardAdmin_forecastBreakage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/breakage/forecast", body=body)

    def giftCardAdmin_listBreakageForecasts(self) -> object:
        """GET /api/v1/gift-cards/admin/breakage/forecasts · operationId: giftCardAdmin_listBreakageForecasts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/breakage/forecasts")

    def giftCardAdmin_listCards(self) -> object:
        """GET /api/v1/gift-cards/admin/cards · operationId: giftCardAdmin_listCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/cards")

    def giftCardAdmin_cancelCard(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/cards/{id}/cancel · operationId: giftCardAdmin_cancelCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/cancel", path_params={"id": id}, body=body)

    def giftCardAdmin_lockCard(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/cards/{id}/lock · operationId: giftCardAdmin_lockCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/lock", path_params={"id": id}, body=body)

    def giftCardAdmin_resetCardPinAdmin(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/cards/{id}/pin/reset · operationId: giftCardAdmin_resetCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/pin/reset", path_params={"id": id}, body=body)

    def giftCardAdmin_unlockCardPinAdmin(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/cards/{id}/pin/unlock · operationId: giftCardAdmin_unlockCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/pin/unlock", path_params={"id": id}, body=body)

    def giftCardAdmin_unlockCard(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/cards/{id}/unlock · operationId: giftCardAdmin_unlockCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/unlock", path_params={"id": id}, body=body)

    def giftCardAdmin_listCorporateIssuances(self) -> object:
        """GET /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_listCorporateIssuances · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/corporate-issuances")

    def giftCardAdmin_requestCorporateIssuance(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_requestCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/corporate-issuances", body=body)

    def giftCardAdmin_approveCorporateIssuance(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/corporate-issuances/{id}/approve · operationId: giftCardAdmin_approveCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/corporate-issuances/{id}/approve", path_params={"id": id}, body=body)

    def giftCardAdmin_rejectCorporateIssuance(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/corporate-issuances/{id}/reject · operationId: giftCardAdmin_rejectCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/corporate-issuances/{id}/reject", path_params={"id": id}, body=body)

    def giftCardAdmin_setProgramKyc(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/corporate-programs/{id}/kyc · operationId: giftCardAdmin_setProgramKyc · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/corporate-programs/{id}/kyc", path_params={"id": id}, body=body)

    def giftCardAdmin_listDistributions(self) -> object:
        """GET /api/v1/gift-cards/admin/distributions · operationId: giftCardAdmin_listDistributions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/distributions")

    def giftCardAdmin_processQueuedDistributions(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/distributions/process · operationId: giftCardAdmin_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/distributions/process", body=body)

    def giftCardMerchantNetworkAdmin_issueCredentials(self, onboardingId: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId} · operationId: giftCardMerchantNetworkAdmin_issueCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId}", path_params={"onboardingId": onboardingId}, body=body)

    def giftCardMerchantNetworkAdmin_adminListIntents(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/intents · operationId: giftCardMerchantNetworkAdmin_adminListIntents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/intents")

    def giftCardMerchantNetworkAdmin_adminListLedger(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/ledger · operationId: giftCardMerchantNetworkAdmin_adminListLedger · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/ledger")

    def giftCardMerchantNetworkAdmin_adminListPayments(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/payments · operationId: giftCardMerchantNetworkAdmin_adminListPayments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/payments")

    def giftCardMerchantNetworkAdmin_reconcile(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/reconcile · operationId: giftCardMerchantNetworkAdmin_reconcile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/reconcile")

    def giftCardMerchantNetworkAdmin_adminListRefunds(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/refunds · operationId: giftCardMerchantNetworkAdmin_adminListRefunds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/refunds")

    def giftCardMerchantNetworkAdmin_adminListSettlements(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/settlements · operationId: giftCardMerchantNetworkAdmin_adminListSettlements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/settlements")

    def giftCardMerchantNetworkAdmin_settleMerchantSettlement(self, settlementId: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle · operationId: giftCardMerchantNetworkAdmin_settleMerchantSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle", path_params={"settlementId": settlementId}, body=body)

    def giftCardMerchantNetworkAdmin_adminListWebhookEvents(self) -> object:
        """GET /api/v1/gift-cards/admin/merchant-network/webhook-events · operationId: giftCardMerchantNetworkAdmin_adminListWebhookEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/merchant-network/webhook-events")

    def giftCardMerchantNetworkAdmin_processWebhookQueue(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/merchant-network/webhooks/process · operationId: giftCardMerchantNetworkAdmin_processWebhookQueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/merchant-network/webhooks/process", body=body)

    def giftCardAdmin_getGiftCardPolicy(self) -> object:
        """GET /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/policy")

    def giftCardAdmin_updateGiftCardPolicy(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_updateGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/policy", body=body)

    def giftCardAdmin_listRedemptions(self) -> object:
        """GET /api/v1/gift-cards/admin/redemptions · operationId: giftCardAdmin_listRedemptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/redemptions")

    def giftCardAdmin_listSecurityChecks(self) -> object:
        """GET /api/v1/gift-cards/admin/security-checks · operationId: giftCardAdmin_listSecurityChecks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/security-checks")

    def giftCardAdmin_adminSummary(self) -> object:
        """GET /api/v1/gift-cards/admin/summary · operationId: giftCardAdmin_adminSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/summary")

    def giftCardAdmin_listTemplates(self) -> object:
        """GET /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/templates")

    def giftCardAdmin_createTemplate(self, body: object) -> object:
        """POST /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/templates", body=body)

    def giftCardAdmin_listTransfersAdmin(self) -> object:
        """GET /api/v1/gift-cards/admin/transfers · operationId: giftCardAdmin_listTransfersAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/transfers")

    def giftCardAdmin_listWalletRedemptionsAdmin(self) -> object:
        """GET /api/v1/gift-cards/admin/wallet-redemptions · operationId: giftCardAdmin_listWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/wallet-redemptions")

    def giftCardAdmin_reverseWalletRedemptionAdmin(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse · operationId: giftCardAdmin_reverseWalletRedemptionAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse", path_params={"id": id}, body=body)

    def giftCardAdmin_reconcileWalletRedemptionsAdmin(self) -> object:
        """GET /api/v1/gift-cards/admin/wallet-redemptions/reconcile · operationId: giftCardAdmin_reconcileWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/admin/wallet-redemptions/reconcile")

    def giftCardPlatform_createAiRecommendation(self, body: object) -> object:
        """POST /api/v1/gift-cards/ai-recommendations · operationId: giftCardPlatform_createAiRecommendation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/ai-recommendations", body=body)

    def giftCardPlatform_listAnalytics(self) -> object:
        """GET /api/v1/gift-cards/analytics · operationId: giftCardPlatform_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/analytics")

    def giftCardPlatform_upsertAnalytics(self, body: object) -> object:
        """POST /api/v1/gift-cards/analytics · operationId: giftCardPlatform_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/analytics", body=body)

    def giftCardPlatform_listBatches(self) -> object:
        """GET /api/v1/gift-cards/batches · operationId: giftCardPlatform_listBatches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/batches")

    def giftCardPlatform_createBatch(self, body: object) -> object:
        """POST /api/v1/gift-cards/batches · operationId: giftCardPlatform_createBatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/batches", body=body)

    def giftCardPlatform_listCards(self) -> object:
        """GET /api/v1/gift-cards/cards · operationId: giftCardPlatform_listCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards")

    def giftCardPlatform_activateCard(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/activate · operationId: giftCardPlatform_activateCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/activate", path_params={"id": id}, body=body)

    def giftCardPlatform_getCardBalance(self, id: str) -> object:
        """GET /api/v1/gift-cards/cards/{id}/balance · operationId: giftCardPlatform_getCardBalance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards/{id}/balance", path_params={"id": id})

    def giftCardPlatform_getCardBarcodePng(self, id: str) -> object:
        """GET /api/v1/gift-cards/cards/{id}/barcode.png · operationId: giftCardPlatform_getCardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards/{id}/barcode.png", path_params={"id": id})

    def giftCardPlatform_addLifecycleEvent(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/events · operationId: giftCardPlatform_addLifecycleEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/events", path_params={"id": id}, body=body)

    def giftCardPlatform_getCardInfo(self, id: str) -> object:
        """GET /api/v1/gift-cards/cards/{id}/info · operationId: giftCardPlatform_getCardInfo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards/{id}/info", path_params={"id": id})

    def giftCardPlatform_issueAndDeliver(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/issue · operationId: giftCardPlatform_issueAndDeliver · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/issue", path_params={"id": id}, body=body)

    def giftCardPlatform_setCardPin(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/pin · operationId: giftCardPlatform_setCardPin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/pin", path_params={"id": id}, body=body)

    def giftCardPlatform_changeCardPin(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/pin/change · operationId: giftCardPlatform_changeCardPin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/pin/change", path_params={"id": id}, body=body)

    def giftCardPlatform_getCardQrPng(self, id: str) -> object:
        """GET /api/v1/gift-cards/cards/{id}/qr.png · operationId: giftCardPlatform_getCardQrPng · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards/{id}/qr.png", path_params={"id": id})

    def giftCardPlatform_redeemToWallet(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/redeem-to-wallet · operationId: giftCardPlatform_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/redeem-to-wallet", path_params={"id": id}, body=body)

    def giftCardPlatform_reloadCard(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/reload · operationId: giftCardPlatform_reloadCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/reload", path_params={"id": id}, body=body)

    def giftCardPlatform_listReloads(self, id: str) -> object:
        """GET /api/v1/gift-cards/cards/{id}/reloads · operationId: giftCardPlatform_listReloads · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards/{id}/reloads", path_params={"id": id})

    def giftCardPlatform_getCardTransactions(self, id: str) -> object:
        """GET /api/v1/gift-cards/cards/{id}/transactions · operationId: giftCardPlatform_getCardTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/cards/{id}/transactions", path_params={"id": id})

    def giftCardPlatform_transferGiftCard(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/cards/{id}/transfer · operationId: giftCardPlatform_transferGiftCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/{id}/transfer", path_params={"id": id}, body=body)

    def giftCardPlatform_resolveScannedCard(self, body: object) -> object:
        """POST /api/v1/gift-cards/cards/scan · operationId: giftCardPlatform_resolveScannedCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/cards/scan", body=body)

    def giftCardPlatform_listCorporatePrograms(self) -> object:
        """GET /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_listCorporatePrograms · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/corporate-programs")

    def giftCardPlatform_createCorporateProgram(self, body: object) -> object:
        """POST /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_createCorporateProgram · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/corporate-programs", body=body)

    def giftCardPlatform_createDistribution(self, body: object) -> object:
        """POST /api/v1/gift-cards/distributions · operationId: giftCardPlatform_createDistribution · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/distributions", body=body)

    def giftCardPlatform_deliverDistribution(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/distributions/{id}/deliver · operationId: giftCardPlatform_deliverDistribution · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/distributions/{id}/deliver", path_params={"id": id}, body=body)

    def giftCardPlatform_processQueuedDistributions(self, body: object) -> object:
        """POST /api/v1/gift-cards/distributions/process · operationId: giftCardPlatform_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/distributions/process", body=body)

    def giftCardPlatform_listExternalOrders(self) -> object:
        """GET /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_listExternalOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/external-orders")

    def giftCardPlatform_createExternalOrder(self, body: object) -> object:
        """POST /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_createExternalOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/external-orders", body=body)

    def giftCardPlatform_settleExternalOrder(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/external-orders/{id}/settle · operationId: giftCardPlatform_settleExternalOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/external-orders/{id}/settle", path_params={"id": id}, body=body)

    def giftCardPlatform_listListings(self) -> object:
        """GET /api/v1/gift-cards/listings · operationId: giftCardPlatform_listListings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/listings")

    def giftCardPlatform_createListing(self, body: object) -> object:
        """POST /api/v1/gift-cards/listings · operationId: giftCardPlatform_createListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/listings", body=body)

    def giftCardPlatform_listMyCards(self) -> object:
        """GET /api/v1/gift-cards/mine · operationId: giftCardPlatform_listMyCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/mine")

    def giftCardPlatform_listOnboardings(self) -> object:
        """GET /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_listOnboardings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/onboardings")

    def giftCardPlatform_createOnboarding(self, body: object) -> object:
        """POST /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_createOnboarding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/onboardings", body=body)

    def giftCardPlatform_updateOnboarding(self, id: str, body: object) -> object:
        """PATCH /api/v1/gift-cards/onboardings/{id}/status · operationId: giftCardPlatform_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/gift-cards/onboardings/{id}/status", path_params={"id": id}, body=body)

    def giftCardMerchantPayments_getPaymentStatus(self, intentId: str) -> object:
        """GET /api/v1/gift-cards/payments/{intentId} · operationId: giftCardMerchantPayments_getPaymentStatus · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/payments/{intentId}", path_params={"intentId": intentId})

    def giftCardMerchantPayments_capturePayment(self, intentId: str, body: object) -> object:
        """POST /api/v1/gift-cards/payments/{intentId}/capture · operationId: giftCardMerchantPayments_capturePayment · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/payments/{intentId}/capture", path_params={"intentId": intentId}, body=body)

    def giftCardMerchantPayments_voidAuthorization(self, intentId: str, body: object) -> object:
        """POST /api/v1/gift-cards/payments/{intentId}/void · operationId: giftCardMerchantPayments_voidAuthorization · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/payments/{intentId}/void", path_params={"intentId": intentId}, body=body)

    def giftCardMerchantPayments_authorizePayment(self, body: object) -> object:
        """POST /api/v1/gift-cards/payments/authorize · operationId: giftCardMerchantPayments_authorizePayment · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/payments/authorize", body=body)

    def giftCardMerchantPayments_listMyIntents(self) -> object:
        """GET /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_listMyIntents · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/payments/intents")

    def giftCardMerchantPayments_createIntent(self, body: object) -> object:
        """POST /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_createIntent · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/payments/intents", body=body)

    def giftCardMerchantPayments_listMyPayments(self) -> object:
        """GET /api/v1/gift-cards/payments/payments · operationId: giftCardMerchantPayments_listMyPayments · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/payments/payments")

    def giftCardMerchantPayments_refundPayment(self, paymentId: str, body: object) -> object:
        """POST /api/v1/gift-cards/payments/payments/{paymentId}/refund · operationId: giftCardMerchantPayments_refundPayment · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/payments/payments/{paymentId}/refund", path_params={"paymentId": paymentId}, body=body)

    def giftCardMerchantPayments_listMyWebhookEvents(self) -> object:
        """GET /api/v1/gift-cards/payments/webhook-events · operationId: giftCardMerchantPayments_listMyWebhookEvents · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/payments/webhook-events")

    def giftCardPlatform_getGiftCardPolicy(self) -> object:
        """GET /api/v1/gift-cards/policy · operationId: giftCardPlatform_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/policy")

    def giftCardPlatform_listProviders(self) -> object:
        """GET /api/v1/gift-cards/providers · operationId: giftCardPlatform_listProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/providers")

    def giftCardPlatform_registerProvider(self, body: object) -> object:
        """POST /api/v1/gift-cards/providers · operationId: giftCardPlatform_registerProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/providers", body=body)

    def giftCardPublicApi_redeem(self, body: object) -> object:
        """POST /api/v1/gift-cards/redeem · operationId: giftCardPublicApi_redeem · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/redeem", body=body)

    def giftCardPlatform_redeem(self, body: object) -> object:
        """POST /api/v1/gift-cards/redemptions · operationId: giftCardPlatform_redeem · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/redemptions", body=body)

    def giftCardPublicApi_reverse(self, reference: str, body: object) -> object:
        """POST /api/v1/gift-cards/redemptions/{reference}/reverse · operationId: giftCardPublicApi_reverse · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/redemptions/{reference}/reverse", path_params={"reference": reference}, body=body)

    def giftCardPublicApi_sandboxTestCards(self, body: object) -> object:
        """POST /api/v1/gift-cards/sandbox/test-cards · operationId: giftCardPublicApi_sandboxTestCards · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/sandbox/test-cards", body=body)

    def giftCardPlatform_runSecurityCheck(self, body: object) -> object:
        """POST /api/v1/gift-cards/security-checks · operationId: giftCardPlatform_runSecurityCheck · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/security-checks", body=body)

    def giftCardStore_adminCards(self) -> object:
        """GET /api/v1/gift-cards/store/admin/cards · operationId: giftCardStore_adminCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/admin/cards")

    def giftCardStore_adminCardDetail(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/admin/cards/{id} · operationId: giftCardStore_adminCardDetail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/admin/cards/{id}", path_params={"id": id})

    def giftCardStore_adminCancel(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/cards/{id}/cancel · operationId: giftCardStore_adminCancel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/cancel", path_params={"id": id}, body=body)

    def giftCardStore_adminReveal(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/cards/{id}/reveal · operationId: giftCardStore_adminReveal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/reveal", path_params={"id": id}, body=body)

    def giftCardStore_adminSuspend(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/cards/{id}/suspend · operationId: giftCardStore_adminSuspend · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/suspend", path_params={"id": id}, body=body)

    def giftCardStore_adminUnsuspend(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/cards/{id}/unsuspend · operationId: giftCardStore_adminUnsuspend · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/unsuspend", path_params={"id": id}, body=body)

    def giftCardStore_adminCatalogue(self) -> object:
        """GET /api/v1/gift-cards/store/admin/catalogue · operationId: giftCardStore_adminCatalogue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/admin/catalogue")

    def giftCardStore_adminSeedCatalogue(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/catalogue/seed · operationId: giftCardStore_adminSeedCatalogue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/catalogue/seed", body=body)

    def giftCardStore_adminCreateDenomination(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/denominations · operationId: giftCardStore_adminCreateDenomination · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/denominations", body=body)

    def giftCardStore_adminUpdateDenomination(self, id: str, body: object) -> object:
        """PATCH /api/v1/gift-cards/store/admin/denominations/{id} · operationId: giftCardStore_adminUpdateDenomination · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/gift-cards/store/admin/denominations/{id}", path_params={"id": id}, body=body)

    def giftCardStore_adminRefreshDenominationLadders(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/denominations/refresh · operationId: giftCardStore_adminRefreshDenominationLadders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/denominations/refresh", body=body)

    def giftCardStore_adminGetDesign(self) -> object:
        """GET /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminGetDesign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/admin/design")

    def giftCardStore_adminUpdateDesign(self, body: object) -> object:
        """PUT /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminUpdateDesign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/gift-cards/store/admin/design", body=body)

    def giftCardStore_adminFxStatus(self) -> object:
        """GET /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminFxStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/admin/fx")

    def giftCardStore_adminUpdateFxConfig(self, body: object) -> object:
        """PUT /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminUpdateFxConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/gift-cards/store/admin/fx", body=body)

    def giftCardStore_adminUpsertFxPolicy(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/fx-policies · operationId: giftCardStore_adminUpsertFxPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/fx-policies", body=body)

    def giftCardStore_adminRefreshFxRates(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/fx/refresh · operationId: giftCardStore_adminRefreshFxRates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/fx/refresh", body=body)

    def giftCardStore_adminOrders(self) -> object:
        """GET /api/v1/gift-cards/store/admin/orders · operationId: giftCardStore_adminOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/admin/orders")

    def giftCardStore_adminUpsertRegion(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/admin/regions · operationId: giftCardStore_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/admin/regions", body=body)

    def giftCardStore_cardPackage(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/cards/{id} · operationId: giftCardStore_cardPackage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/cards/{id}", path_params={"id": id})

    def giftCardStore_cardBackPng(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/cards/{id}/back.png · operationId: giftCardStore_cardBackPng · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/cards/{id}/back.png", path_params={"id": id})

    def giftCardStore_cardBarcodePng(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/cards/{id}/barcode.png · operationId: giftCardStore_cardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/cards/{id}/barcode.png", path_params={"id": id})

    def giftCardStore_cardFrontPng(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/cards/{id}/front.png · operationId: giftCardStore_cardFrontPng · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/cards/{id}/front.png", path_params={"id": id})

    def giftCardStore_cardQrPng(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/cards/{id}/qr.png · operationId: giftCardStore_cardQrPng · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/cards/{id}/qr.png", path_params={"id": id})

    def giftCardStore_redeemToWallet(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/store/cards/{id}/redeem-to-wallet · operationId: giftCardStore_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/cards/{id}/redeem-to-wallet", path_params={"id": id}, body=body)

    def giftCardStore_revealCardCredentials(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/store/cards/{id}/reveal · operationId: giftCardStore_revealCardCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/cards/{id}/reveal", path_params={"id": id}, body=body)

    def giftCardStore_getCatalogue(self) -> object:
        """GET /api/v1/gift-cards/store/catalogue · operationId: giftCardStore_getCatalogue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/catalogue")

    def giftCardStore_claim(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/claim · operationId: giftCardStore_claim · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/claim", body=body)

    def giftCardStore_getDesignPreviewBack(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/designs/{id}/back.png · operationId: giftCardStore_getDesignPreviewBack · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/designs/{id}/back.png", path_params={"id": id})

    def giftCardStore_getDesignPreviewFront(self, id: str) -> object:
        """GET /api/v1/gift-cards/store/designs/{id}/front.png · operationId: giftCardStore_getDesignPreviewFront · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/designs/{id}/front.png", path_params={"id": id})

    def giftCardStore_myCards(self) -> object:
        """GET /api/v1/gift-cards/store/mine · operationId: giftCardStore_myCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/mine")

    def giftCardStore_purchaseByOrder(self, orderId: str) -> object:
        """GET /api/v1/gift-cards/store/orders/{orderId} · operationId: giftCardStore_purchaseByOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/orders/{orderId}", path_params={"orderId": orderId})

    def giftCardStore_orderReceipt(self, orderId: str) -> object:
        """GET /api/v1/gift-cards/store/orders/{orderId}/receipt · operationId: giftCardStore_orderReceipt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/orders/{orderId}/receipt", path_params={"orderId": orderId})

    def giftCardStore_purchase(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/purchase · operationId: giftCardStore_purchase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/purchase", body=body)

    def giftCardStore_quote(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/quote · operationId: giftCardStore_quote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/quote", body=body)

    def giftCardStore_redeemCodeToWallet(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/redeem-code-to-wallet · operationId: giftCardStore_redeemCodeToWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/redeem-code-to-wallet", body=body)

    def giftCardStore_getThemeLibrary(self) -> object:
        """GET /api/v1/gift-cards/store/themes · operationId: giftCardStore_getThemeLibrary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/themes")

    def giftCardStore_verifyCardByReferencePost(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/verify · operationId: giftCardStore_verifyCardByReferencePost · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/verify", body=body)

    def giftCardStore_verifyCard(self, reference: str) -> object:
        """GET /api/v1/gift-cards/store/verify/{reference} · operationId: giftCardStore_verifyCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/store/verify/{reference}", path_params={"reference": reference})

    def giftCardStore_webhook(self, body: object) -> object:
        """POST /api/v1/gift-cards/store/webhooks/payment · operationId: giftCardStore_webhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/store/webhooks/payment", body=body)

    def giftCardPlatform_listTemplates(self) -> object:
        """GET /api/v1/gift-cards/templates · operationId: giftCardPlatform_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/templates")

    def giftCardPlatform_createTemplate(self, body: object) -> object:
        """POST /api/v1/gift-cards/templates · operationId: giftCardPlatform_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/templates", body=body)

    def giftCardPublicApi_transactions(self) -> object:
        """GET /api/v1/gift-cards/transactions · operationId: giftCardPublicApi_transactions · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/gift-cards/transactions")

    def giftCardPlatform_acceptTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/transfers/{id}/accept · operationId: giftCardPlatform_acceptTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/transfers/{id}/accept", path_params={"id": id}, body=body)

    def giftCardPlatform_declineTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/gift-cards/transfers/{id}/decline · operationId: giftCardPlatform_declineTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/gift-cards/transfers/{id}/decline", path_params={"id": id}, body=body)

    def giftCardPlatform_listMyTransfers(self) -> object:
        """GET /api/v1/gift-cards/transfers/mine · operationId: giftCardPlatform_listMyTransfers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/gift-cards/transfers/mine")

    def giftCardPublicApi_validateCard(self, body: object) -> object:
        """POST /api/v1/gift-cards/validate · operationId: giftCardPublicApi_validateCard · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/gift-cards/validate", body=body)

    def globalReadiness_listScores(self) -> object:
        """GET /api/v1/global-readiness/scores · operationId: globalReadiness_listScores · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/global-readiness/scores")

    def globalReadiness_upsertScore(self, body: object) -> object:
        """POST /api/v1/global-readiness/scores · operationId: globalReadiness_upsertScore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/global-readiness/scores", body=body)

    def governanceCharter_listBodies(self) -> object:
        """GET /api/v1/governance-charter/bodies · operationId: governanceCharter_listBodies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-charter/bodies")

    def governanceCharter_createBody(self, body: object) -> object:
        """POST /api/v1/governance-charter/bodies · operationId: governanceCharter_createBody · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-charter/bodies", body=body)

    def governanceCharter_listMembers(self, bodyId: str) -> object:
        """GET /api/v1/governance-charter/bodies/{bodyId}/members · operationId: governanceCharter_listMembers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-charter/bodies/{bodyId}/members", path_params={"bodyId": bodyId})

    def governanceCharter_addMember(self, body: object) -> object:
        """POST /api/v1/governance-charter/members · operationId: governanceCharter_addMember · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-charter/members", body=body)

    def governanceRepository_listChecklists(self) -> object:
        """GET /api/v1/governance-repository/checklists · operationId: governanceRepository_listChecklists · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-repository/checklists")

    def governanceRepository_createChecklist(self, body: object) -> object:
        """POST /api/v1/governance-repository/checklists · operationId: governanceRepository_createChecklist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-repository/checklists", body=body)

    def governanceRepository_listSchemas(self) -> object:
        """GET /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_listSchemas · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-repository/metadata-schemas")

    def governanceRepository_createSchema(self, body: object) -> object:
        """POST /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_createSchema · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-repository/metadata-schemas", body=body)

    def governanceRepository_listPolicies(self) -> object:
        """GET /api/v1/governance-repository/policies · operationId: governanceRepository_listPolicies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-repository/policies")

    def governanceRepository_createPolicy(self, body: object) -> object:
        """POST /api/v1/governance-repository/policies · operationId: governanceRepository_createPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-repository/policies", body=body)

    def governanceRepository_listRisks(self) -> object:
        """GET /api/v1/governance-repository/risks · operationId: governanceRepository_listRisks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-repository/risks")

    def governanceRepository_createRisk(self, body: object) -> object:
        """POST /api/v1/governance-repository/risks · operationId: governanceRepository_createRisk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-repository/risks", body=body)

    def governanceRepository_listSops(self) -> object:
        """GET /api/v1/governance-repository/sops · operationId: governanceRepository_listSops · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-repository/sops")

    def governanceRepository_createSop(self, body: object) -> object:
        """POST /api/v1/governance-repository/sops · operationId: governanceRepository_createSop · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-repository/sops", body=body)

    def governanceRepository_listRadar(self) -> object:
        """GET /api/v1/governance-repository/technology-radar · operationId: governanceRepository_listRadar · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/governance-repository/technology-radar")

    def governanceRepository_addRadar(self, body: object) -> object:
        """POST /api/v1/governance-repository/technology-radar · operationId: governanceRepository_addRadar · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/governance-repository/technology-radar", body=body)

    def governmentCatalogue_get_agencies(self) -> object:
        """GET /api/v1/government-services/agencies · operationId: governmentCatalogue_get_agencies · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/government-services/agencies")

    def governmentCatalogue_get_categories(self) -> object:
        """GET /api/v1/government-services/categories · operationId: governmentCatalogue_get_categories · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/government-services/categories")

    def governmentCatalogue_post_notifications_provider(self, provider: str, body: object) -> object:
        """POST /api/v1/government-services/notifications/{provider} · operationId: governmentCatalogue_post_notifications_provider · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/government-services/notifications/{provider}", path_params={"provider": provider}, body=body)

    def governmentCatalogue_get_payments(self) -> object:
        """GET /api/v1/government-services/payments · operationId: governmentCatalogue_get_payments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/government-services/payments")

    def governmentCatalogue_get_payments_id(self, id: str) -> object:
        """GET /api/v1/government-services/payments/{id} · operationId: governmentCatalogue_get_payments_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/government-services/payments/{id}", path_params={"id": id})

    def governmentCatalogue_get_payments_id_verifications(self, id: str) -> object:
        """GET /api/v1/government-services/payments/{id}/verifications · operationId: governmentCatalogue_get_payments_id_verifications · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/government-services/payments/{id}/verifications", path_params={"id": id})

    def governmentCatalogue_post_payments_id_verify(self, id: str, body: object) -> object:
        """POST /api/v1/government-services/payments/{id}/verify · operationId: governmentCatalogue_post_payments_id_verify · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/government-services/payments/{id}/verify", path_params={"id": id}, body=body)

    def governmentCatalogue_post_payments_initiate(self, body: object) -> object:
        """POST /api/v1/government-services/payments/initiate · operationId: governmentCatalogue_post_payments_initiate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/government-services/payments/initiate", body=body)

    def governmentProvider_get_readiness(self) -> object:
        """GET /api/v1/government-services/provider/readiness · operationId: governmentProvider_get_readiness · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/government-services/provider/readiness")

    def governmentProvider_post_sync(self, body: object) -> object:
        """POST /api/v1/government-services/provider/sync · operationId: governmentProvider_post_sync · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/government-services/provider/sync", body=body)

    def governmentCatalogue_get_services(self) -> object:
        """GET /api/v1/government-services/services · operationId: governmentCatalogue_get_services · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/government-services/services")

    def governmentCatalogue_get_services_id(self, id: str) -> object:
        """GET /api/v1/government-services/services/{id} · operationId: governmentCatalogue_get_services_id · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/government-services/services/{id}", path_params={"id": id})

    def governmentEdition_createProcurement(self, body: object) -> object:
        """POST /api/v1/government/procurement · operationId: governmentEdition_createProcurement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/government/procurement", body=body)

    def governmentEdition_createPublicTender(self, body: object) -> object:
        """POST /api/v1/government/public-tenders · operationId: governmentEdition_createPublicTender · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/government/public-tenders", body=body)

    def i18nPlatform_listJobs(self) -> object:
        """GET /api/v1/i18n/translation-jobs · operationId: i18nPlatform_listJobs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/i18n/translation-jobs")

    def i18nPlatform_createJob(self, body: object) -> object:
        """POST /api/v1/i18n/translation-jobs · operationId: i18nPlatform_createJob · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/i18n/translation-jobs", body=body)

    def i18nPlatform_listMemories(self) -> object:
        """GET /api/v1/i18n/translation-memories · operationId: i18nPlatform_listMemories · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/i18n/translation-memories")

    def i18nPlatform_storeMemory(self, body: object) -> object:
        """POST /api/v1/i18n/translation-memories · operationId: i18nPlatform_storeMemory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/i18n/translation-memories", body=body)

    def identityVerification_listAttempts(self) -> object:
        """GET /api/v1/identity-verification/attempts · operationId: identityVerification_listAttempts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/identity-verification/attempts")

    def identityVerification_createAttempt(self, body: object) -> object:
        """POST /api/v1/identity-verification/attempts · operationId: identityVerification_createAttempt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/identity-verification/attempts", body=body)

    def identityVerification_attachDocument(self, body: object) -> object:
        """POST /api/v1/identity-verification/documents · operationId: identityVerification_attachDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/identity-verification/documents", body=body)

    def identityVerification_listProviders(self) -> object:
        """GET /api/v1/identity-verification/providers · operationId: identityVerification_listProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/identity-verification/providers")

    def identityVerification_registerProvider(self, body: object) -> object:
        """POST /api/v1/identity-verification/providers · operationId: identityVerification_registerProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/identity-verification/providers", body=body)

    def innovationLab_createBeta(self, body: object) -> object:
        """POST /api/v1/innovation-lab/betas · operationId: innovationLab_createBeta · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/innovation-lab/betas", body=body)

    def innovationLab_joinBeta(self, id: str, body: object) -> object:
        """POST /api/v1/innovation-lab/betas/{id}/join · operationId: innovationLab_joinBeta · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/innovation-lab/betas/{id}/join", path_params={"id": id}, body=body)

    def innovationLab_listProjects(self) -> object:
        """GET /api/v1/innovation-lab/projects · operationId: innovationLab_listProjects · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/innovation-lab/projects")

    def innovationLab_createProject(self, body: object) -> object:
        """POST /api/v1/innovation-lab/projects · operationId: innovationLab_createProject · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/innovation-lab/projects", body=body)

    def innovationLab_advanceStage(self, id: str, body: object) -> object:
        """POST /api/v1/innovation-lab/projects/{id}/stage · operationId: innovationLab_advanceStage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/innovation-lab/projects/{id}/stage", path_params={"id": id}, body=body)

    def installment_createPlan(self, productId: str, body: object) -> object:
        """POST /api/v1/installments/{productId}/plans · operationId: installment_createPlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/installments/{productId}/plans", path_params={"productId": productId}, body=body)

    def installment_listPlans(self) -> object:
        """GET /api/v1/installments/my/plans · operationId: installment_listPlans · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/installments/my/plans")

    def installment_payoff(self, planId: str, body: object) -> object:
        """POST /api/v1/installments/plans/{planId}/payoff · operationId: installment_payoff · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/installments/plans/{planId}/payoff", path_params={"planId": planId}, body=body)

    def installment_pay(self, scheduleId: str, body: object) -> object:
        """POST /api/v1/installments/schedules/{scheduleId}/pay · operationId: installment_pay · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/installments/schedules/{scheduleId}/pay", path_params={"scheduleId": scheduleId}, body=body)

    def integrationGateway_createAdr(self, body: object) -> object:
        """POST /api/v1/integration-gateway/adrs · operationId: integrationGateway_createAdr · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integration-gateway/adrs", body=body)

    def integrationGateway_createGateway(self, body: object) -> object:
        """POST /api/v1/integration-gateway/gateways · operationId: integrationGateway_createGateway · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integration-gateway/gateways", body=body)

    def integrationMarketplace_listConnectors(self) -> object:
        """GET /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_listConnectors · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integration-marketplace/connectors")

    def integrationMarketplace_registerConnector(self, body: object) -> object:
        """POST /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_registerConnector · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integration-marketplace/connectors", body=body)

    def integrationMarketplace_listInstallations(self) -> object:
        """GET /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integration-marketplace/installations")

    def integrationMarketplace_installConnector(self, body: object) -> object:
        """POST /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_installConnector · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integration-marketplace/installations", body=body)

    def telegram_completeAccountLink(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/account/link · operationId: telegram_completeAccountLink · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/account/link", body=body)

    def telegram_analytics(self) -> object:
        """GET /api/v1/integrations/telegram/admin/analytics · operationId: telegram_analytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/telegram/admin/analytics")

    def telegram_getConfig(self) -> object:
        """GET /api/v1/integrations/telegram/admin/config · operationId: telegram_getConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/telegram/admin/config")

    def telegram_updateConfig(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/admin/config · operationId: telegram_updateConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/admin/config", body=body)

    def telegram_disconnect(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/admin/disconnect · operationId: telegram_disconnect · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/admin/disconnect", body=body)

    def telegram_health(self) -> object:
        """GET /api/v1/integrations/telegram/admin/health · operationId: telegram_health · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/telegram/admin/health")

    def telegram_setWebhook(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/admin/set-webhook · operationId: telegram_setWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/admin/set-webhook", body=body)

    def telegram_testConnection(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/admin/test-connection · operationId: telegram_testConnection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/admin/test-connection", body=body)

    def telegram_usage(self) -> object:
        """GET /api/v1/integrations/telegram/admin/usage · operationId: telegram_usage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/telegram/admin/usage")

    def telegram_resumeCheckout(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/checkout/resume · operationId: telegram_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/checkout/resume", body=body)

    def telegram_miniAppSession(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/mini-app/session · operationId: telegram_miniAppSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/mini-app/session", body=body)

    def telegram_vendorTelegramConfig(self) -> object:
        """GET /api/v1/integrations/telegram/vendor/config · operationId: telegram_vendorTelegramConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/telegram/vendor/config")

    def telegram_webhookEvent(self, body: object) -> object:
        """POST /api/v1/integrations/telegram/webhook · operationId: telegram_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/telegram/webhook", body=body)

    def windels_health(self) -> object:
        """GET /api/v1/integrations/windels/admin/health · operationId: windels_health · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/windels/admin/health")

    def windels_profile(self) -> object:
        """GET /api/v1/integrations/windels/admin/profile · operationId: windels_profile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/integrations/windels/admin/profile")

    def windels_registerService(self, body: object) -> object:
        """POST /api/v1/integrations/windels/admin/register · operationId: windels_registerService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/windels/admin/register", body=body)

    def windels_replayEvents(self, body: object) -> object:
        """POST /api/v1/integrations/windels/admin/replay · operationId: windels_replayEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/windels/admin/replay", body=body)

    def windels_configureWebhook(self, body: object) -> object:
        """POST /api/v1/integrations/windels/admin/webhook · operationId: windels_configureWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/integrations/windels/admin/webhook", body=body)

    def windels_serviceToken(self, body: object) -> object:
        """POST /api/v1/integrations/windels/auth/token · operationId: windels_serviceToken · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/auth/token", body=body)

    def windels_cart(self) -> object:
        """GET /api/v1/integrations/windels/cart · operationId: windels_cart · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/cart")

    def windels_cartClear(self) -> object:
        """DELETE /api/v1/integrations/windels/cart · operationId: windels_cartClear · public endpoint (no bearer token required)"""
        return self._client.request("DELETE", "/api/v1/integrations/windels/cart")

    def windels_cartAdd(self, body: object) -> object:
        """POST /api/v1/integrations/windels/cart/items · operationId: windels_cartAdd · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/cart/items", body=body)

    def windels_cartUpdate(self, productId: str, body: object) -> object:
        """PATCH /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartUpdate · public endpoint (no bearer token required)"""
        return self._client.request("PATCH", "/api/v1/integrations/windels/cart/items/{productId}", path_params={"productId": productId}, body=body)

    def windels_cartRemove(self, productId: str) -> object:
        """DELETE /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartRemove · public endpoint (no bearer token required)"""
        return self._client.request("DELETE", "/api/v1/integrations/windels/cart/items/{productId}", path_params={"productId": productId})

    def windels_productDetail(self, id: str) -> object:
        """GET /api/v1/integrations/windels/catalog/products/{id} · operationId: windels_productDetail · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/catalog/products/{id}", path_params={"id": id})

    def windels_inventory(self, id: str) -> object:
        """GET /api/v1/integrations/windels/catalog/products/{id}/inventory · operationId: windels_inventory · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/catalog/products/{id}/inventory", path_params={"id": id})

    def windels_search(self) -> object:
        """GET /api/v1/integrations/windels/catalog/search · operationId: windels_search · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/catalog/search")

    def windels_checkoutCreate(self, body: object) -> object:
        """POST /api/v1/integrations/windels/checkout · operationId: windels_checkoutCreate · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/checkout", body=body)

    def windels_checkoutGet(self, orderId: str) -> object:
        """GET /api/v1/integrations/windels/checkout/{orderId} · operationId: windels_checkoutGet · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/checkout/{orderId}", path_params={"orderId": orderId})

    def windels_checkoutRefresh(self, orderId: str, body: object) -> object:
        """POST /api/v1/integrations/windels/checkout/{orderId}/refresh · operationId: windels_checkoutRefresh · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/checkout/{orderId}/refresh", path_params={"orderId": orderId}, body=body)

    def windels_customerContext(self) -> object:
        """GET /api/v1/integrations/windels/customer/context · operationId: windels_customerContext · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/customer/context")

    def windels_giftApply(self, body: object) -> object:
        """POST /api/v1/integrations/windels/gift-cards/apply · operationId: windels_giftApply · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/gift-cards/apply", body=body)

    def windels_giftTransactions(self) -> object:
        """GET /api/v1/integrations/windels/gift-cards/transactions · operationId: windels_giftTransactions · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/gift-cards/transactions")

    def windels_giftValidate(self) -> object:
        """GET /api/v1/integrations/windels/gift-cards/validate · operationId: windels_giftValidate · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/gift-cards/validate")

    def windels_orders(self) -> object:
        """GET /api/v1/integrations/windels/orders · operationId: windels_orders · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/orders")

    def windels_orderDetail(self, orderId: str) -> object:
        """GET /api/v1/integrations/windels/orders/{orderId} · operationId: windels_orderDetail · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/orders/{orderId}", path_params={"orderId": orderId})

    def windels_orderCancel(self, orderId: str, body: object) -> object:
        """POST /api/v1/integrations/windels/orders/{orderId}/cancel · operationId: windels_orderCancel · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/orders/{orderId}/cancel", path_params={"orderId": orderId}, body=body)

    def windels_orderItems(self, orderId: str) -> object:
        """GET /api/v1/integrations/windels/orders/{orderId}/items · operationId: windels_orderItems · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/orders/{orderId}/items", path_params={"orderId": orderId})

    def windels_orderStatus(self, orderId: str) -> object:
        """GET /api/v1/integrations/windels/orders/{orderId}/status · operationId: windels_orderStatus · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/orders/{orderId}/status", path_params={"orderId": orderId})

    def windels_tracking(self, orderId: str) -> object:
        """GET /api/v1/integrations/windels/orders/{orderId}/tracking · operationId: windels_tracking · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/orders/{orderId}/tracking", path_params={"orderId": orderId})

    def windels_paymentInitiate(self, body: object) -> object:
        """POST /api/v1/integrations/windels/payment/initiate · operationId: windels_paymentInitiate · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/payment/initiate", body=body)

    def windels_paymentMethods(self) -> object:
        """GET /api/v1/integrations/windels/payment/methods · operationId: windels_paymentMethods · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/payment/methods")

    def windels_paymentStatus(self) -> object:
        """GET /api/v1/integrations/windels/payment/status · operationId: windels_paymentStatus · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/payment/status")

    def windels_refundRequest(self, body: object) -> object:
        """POST /api/v1/integrations/windels/refunds · operationId: windels_refundRequest · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/integrations/windels/refunds", body=body)

    def windels_refundStatus(self, orderId: str) -> object:
        """GET /api/v1/integrations/windels/refunds/{orderId} · operationId: windels_refundStatus · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/integrations/windels/refunds/{orderId}", path_params={"orderId": orderId})

    def intelligence_listAdrs(self) -> object:
        """GET /api/v1/intelligence/adr · operationId: intelligence_listAdrs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/intelligence/adr")

    def intelligence_createAdr(self, body: object) -> object:
        """POST /api/v1/intelligence/adr · operationId: intelligence_createAdr · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/intelligence/adr", body=body)

    def intelligence_listEvents(self) -> object:
        """GET /api/v1/intelligence/calendar/events · operationId: intelligence_listEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/intelligence/calendar/events")

    def intelligence_createEvent(self, body: object) -> object:
        """POST /api/v1/intelligence/calendar/events · operationId: intelligence_createEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/intelligence/calendar/events", body=body)

    def intelligence_listForms(self) -> object:
        """GET /api/v1/intelligence/forms · operationId: intelligence_listForms · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/intelligence/forms")

    def intelligence_createForm(self, body: object) -> object:
        """POST /api/v1/intelligence/forms · operationId: intelligence_createForm · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/intelligence/forms", body=body)

    def intelligence_submitForm(self, formId: str, body: object) -> object:
        """POST /api/v1/intelligence/forms/{formId}/submit · operationId: intelligence_submitForm · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/intelligence/forms/{formId}/submit", path_params={"formId": formId}, body=body)

    def intelligence_listSecrets(self) -> object:
        """GET /api/v1/intelligence/secrets · operationId: intelligence_listSecrets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/intelligence/secrets")

    def intelligence_storeSecret(self, body: object) -> object:
        """POST /api/v1/intelligence/secrets · operationId: intelligence_storeSecret · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/intelligence/secrets", body=body)

    def invoice_listInvoices(self) -> object:
        """GET /api/v1/invoices · operationId: invoice_listInvoices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/invoices")

    def invoice_createInvoice(self, body: object) -> object:
        """POST /api/v1/invoices · operationId: invoice_createInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/invoices", body=body)

    def invoice_getInvoice(self, id: str) -> object:
        """GET /api/v1/invoices/{id} · operationId: invoice_getInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/invoices/{id}", path_params={"id": id})

    def invoice_updateInvoice(self, id: str, body: object) -> object:
        """PUT /api/v1/invoices/{id} · operationId: invoice_updateInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/invoices/{id}", path_params={"id": id}, body=body)

    def invoice_cancelInvoice(self, id: str, body: object) -> object:
        """POST /api/v1/invoices/{id}/cancel · operationId: invoice_cancelInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/invoices/{id}/cancel", path_params={"id": id}, body=body)

    def invoice_issueInvoice(self, id: str, body: object) -> object:
        """POST /api/v1/invoices/{id}/issue · operationId: invoice_issueInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/invoices/{id}/issue", path_params={"id": id}, body=body)

    def invoice_downloadInvoicePdf(self, id: str) -> object:
        """GET /api/v1/invoices/{id}/pdf · operationId: invoice_downloadInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/invoices/{id}/pdf", path_params={"id": id})

    def invoice_getInvoiceReceipt(self, id: str) -> object:
        """GET /api/v1/invoices/{id}/receipt · operationId: invoice_getInvoiceReceipt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/invoices/{id}/receipt", path_params={"id": id})

    def invoice_refundInvoice(self, id: str, body: object) -> object:
        """POST /api/v1/invoices/{id}/refund · operationId: invoice_refundInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/invoices/{id}/refund", path_params={"id": id}, body=body)

    def invoice_sendInvoice(self, id: str, body: object) -> object:
        """POST /api/v1/invoices/{id}/send · operationId: invoice_sendInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/invoices/{id}/send", path_params={"id": id}, body=body)

    def knowledgeGraph_createEdge(self, body: object) -> object:
        """POST /api/v1/knowledge-graph/edges · operationId: knowledgeGraph_createEdge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/knowledge-graph/edges", body=body)

    def knowledgeGraph_listNodes(self) -> object:
        """GET /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_listNodes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/knowledge-graph/nodes")

    def knowledgeGraph_createNode(self, body: object) -> object:
        """POST /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_createNode · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/knowledge-graph/nodes", body=body)

    def knowledgeGraph_search(self) -> object:
        """GET /api/v1/knowledge-graph/search · operationId: knowledgeGraph_search · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/knowledge-graph/search")

    def knowledgeLearning_listAssessments(self) -> object:
        """GET /api/v1/learning-kb/assessments · operationId: knowledgeLearning_listAssessments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/learning-kb/assessments")

    def knowledgeLearning_createAssessment(self, body: object) -> object:
        """POST /api/v1/learning-kb/assessments · operationId: knowledgeLearning_createAssessment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/learning-kb/assessments", body=body)

    def knowledgeLearning_recordAttempt(self, id: str, body: object) -> object:
        """POST /api/v1/learning-kb/assessments/{id}/attempt · operationId: knowledgeLearning_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/learning-kb/assessments/{id}/attempt", path_params={"id": id}, body=body)

    def knowledgeLearning_listTutorials(self) -> object:
        """GET /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_listTutorials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/learning-kb/tutorials")

    def knowledgeLearning_createTutorial(self, body: object) -> object:
        """POST /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_createTutorial · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/learning-kb/tutorials", body=body)

    def learningPlatform_createAssessment(self, body: object) -> object:
        """POST /api/v1/learning/assessments · operationId: learningPlatform_createAssessment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/learning/assessments", body=body)

    def learningPlatform_createPath(self, body: object) -> object:
        """POST /api/v1/learning/paths · operationId: learningPlatform_createPath · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/learning/paths", body=body)

    def legal_acceptDocument(self, documentId: str, body: object) -> object:
        """POST /api/v1/legal/accept/{documentId} · operationId: legal_acceptDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/legal/accept/{documentId}", path_params={"documentId": documentId}, body=body)

    def legal_getAcceptanceStatus(self) -> object:
        """GET /api/v1/legal/acceptance · operationId: legal_getAcceptanceStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/acceptance")

    def legal_listAllDataRequests(self) -> object:
        """GET /api/v1/legal/admin/data-requests · operationId: legal_listAllDataRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/admin/data-requests")

    def legal_fulfillDataRequest(self, id: str, body: object) -> object:
        """PUT /api/v1/legal/admin/data-requests/{id}/fulfill · operationId: legal_fulfillDataRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/legal/admin/data-requests/{id}/fulfill", path_params={"id": id}, body=body)

    def legal_listAllDocuments(self) -> object:
        """GET /api/v1/legal/admin/documents · operationId: legal_listAllDocuments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/admin/documents")

    def legal_publishDocument(self, body: object) -> object:
        """POST /api/v1/legal/admin/documents · operationId: legal_publishDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/legal/admin/documents", body=body)

    def legal_listMyDataRequests(self) -> object:
        """GET /api/v1/legal/data-requests · operationId: legal_listMyDataRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/data-requests")

    def legal_createDataRequest(self, body: object) -> object:
        """POST /api/v1/legal/data-requests · operationId: legal_createDataRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/legal/data-requests", body=body)

    def legal_listPublicDocuments(self) -> object:
        """GET /api/v1/legal/documents · operationId: legal_listPublicDocuments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/documents")

    def legal_getActiveDocument(self, type: str) -> object:
        """GET /api/v1/legal/documents/{type} · operationId: legal_getActiveDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/documents/{type}", path_params={"type": type})

    def legal_exportMyData(self) -> object:
        """GET /api/v1/legal/export-my-data · operationId: legal_exportMyData · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/legal/export-my-data")

    def licensing_post_activations(self, body: object) -> object:
        """POST /api/v1/licensing/activations · operationId: licensing_post_activations · signed installation request only (installation signing not included in the generic client)"""
        return self._client.request("POST", "/api/v1/licensing/activations", body=body)

    def licensing_post_activations_activationId_deactivate(self, activationId: str, body: object) -> object:
        """POST /api/v1/licensing/activations/{activationId}/deactivate · operationId: licensing_post_activations_activationId_deactivate · owner JWT or signed installation request (installation signing not included in the generic client)"""
        return self._client.request("POST", "/api/v1/licensing/activations/{activationId}/deactivate", path_params={"activationId": activationId}, body=body)

    def licensing_get_admin_branding(self, query: Any = None) -> object:
        """GET /api/v1/licensing/admin/branding · operationId: licensing_get_admin_branding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/branding", query=query)

    def licensing_post_admin_branding_id(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/admin/branding/{id} · operationId: licensing_post_admin_branding_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/branding/{id}", path_params={"id": id}, body=body)

    def licensing_get_admin_licenses(self, query: Any = None) -> object:
        """GET /api/v1/licensing/admin/licenses · operationId: licensing_get_admin_licenses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/licenses", query=query)

    def licensing_post_admin_licenses_id_actions(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/admin/licenses/{id}/actions · operationId: licensing_post_admin_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/licenses/{id}/actions", path_params={"id": id}, body=body)

    def licensing_get_admin_licenses_id_activations(self, id: str) -> object:
        """GET /api/v1/licensing/admin/licenses/{id}/activations · operationId: licensing_get_admin_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/licenses/{id}/activations", path_params={"id": id})

    def licensing_post_admin_licenses_id_activations_activationId_reset(self, id: str, activationId: str, body: object) -> object:
        """POST /api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset · operationId: licensing_post_admin_licenses_id_activations_activationId_reset · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset", path_params={"id": id, "activationId": activationId}, body=body)

    def licensing_post_admin_licenses_id_activity_review(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/admin/licenses/{id}/activity-review · operationId: licensing_post_admin_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/licenses/{id}/activity-review", path_params={"id": id}, body=body)

    def licensing_post_admin_licenses_id_compliance(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/admin/licenses/{id}/compliance · operationId: licensing_post_admin_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/licenses/{id}/compliance", path_params={"id": id}, body=body)

    def licensing_get_admin_licenses_id_events(self, id: str) -> object:
        """GET /api/v1/licensing/admin/licenses/{id}/events · operationId: licensing_get_admin_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/licenses/{id}/events", path_params={"id": id})

    def licensing_post_admin_licenses_id_extensions(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/admin/licenses/{id}/extensions · operationId: licensing_post_admin_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/licenses/{id}/extensions", path_params={"id": id}, body=body)

    def licensing_get_admin_licenses_id_payments(self, id: str) -> object:
        """GET /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_get_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/licenses/{id}/payments", path_params={"id": id})

    def licensing_post_admin_licenses_id_payments(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_post_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/licenses/{id}/payments", path_params={"id": id}, body=body)

    def licensing_get_admin_reports(self, query: Any = None) -> object:
        """GET /api/v1/licensing/admin/reports · operationId: licensing_get_admin_reports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/reports", query=query)

    def licensing_get_admin_support_ratings(self, query: Any = None) -> object:
        """GET /api/v1/licensing/admin/support-ratings · operationId: licensing_get_admin_support_ratings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/admin/support-ratings", query=query)

    def licensing_post_admin_support_ratings_ticketId(self, ticketId: str, body: object) -> object:
        """POST /api/v1/licensing/admin/support-ratings/{ticketId} · operationId: licensing_post_admin_support_ratings_ticketId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/admin/support-ratings/{ticketId}", path_params={"ticketId": ticketId}, body=body)

    def licensing_post_downloads(self, body: object) -> object:
        """POST /api/v1/licensing/downloads · operationId: licensing_post_downloads · owner JWT or signed installation request (installation signing not included in the generic client)"""
        return self._client.request("POST", "/api/v1/licensing/downloads", body=body)

    def licensing_post_downloads_consume(self, body: object) -> object:
        """POST /api/v1/licensing/downloads/consume · operationId: licensing_post_downloads_consume · owner JWT or signed installation request (installation signing not included in the generic client)"""
        return self._client.request("POST", "/api/v1/licensing/downloads/consume", body=body)

    def licensing_post_installations_check(self, body: object) -> object:
        """POST /api/v1/licensing/installations/check · operationId: licensing_post_installations_check · signed installation request only (installation signing not included in the generic client)"""
        return self._client.request("POST", "/api/v1/licensing/installations/check", body=body)

    def licensing_get_me_agreements(self, query: Any = None) -> object:
        """GET /api/v1/licensing/me/agreements · operationId: licensing_get_me_agreements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/agreements", query=query)

    def licensing_post_me_agreements(self, body: object) -> object:
        """POST /api/v1/licensing/me/agreements · operationId: licensing_post_me_agreements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/agreements", body=body)

    def licensing_get_me_licenses(self, query: Any = None) -> object:
        """GET /api/v1/licensing/me/licenses · operationId: licensing_get_me_licenses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/licenses", query=query)

    def licensing_get_me_licenses_id_activations(self, id: str) -> object:
        """GET /api/v1/licensing/me/licenses/{id}/activations · operationId: licensing_get_me_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/licenses/{id}/activations", path_params={"id": id})

    def licensing_post_me_licenses_id_activity_review(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/activity-review · operationId: licensing_post_me_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/activity-review", path_params={"id": id}, body=body)

    def licensing_post_me_licenses_id_compliance(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/compliance · operationId: licensing_post_me_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/compliance", path_params={"id": id}, body=body)

    def licensing_get_me_licenses_id_downloads(self, id: str) -> object:
        """GET /api/v1/licensing/me/licenses/{id}/downloads · operationId: licensing_get_me_licenses_id_downloads · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/licenses/{id}/downloads", path_params={"id": id})

    def licensing_post_me_licenses_id_pairings(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/pairings · operationId: licensing_post_me_licenses_id_pairings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/pairings", path_params={"id": id}, body=body)

    def licensing_get_me_licenses_id_renewals(self, id: str, query: Any = None) -> object:
        """GET /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_get_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/licenses/{id}/renewals", path_params={"id": id}, query=query)

    def licensing_post_me_licenses_id_renewals(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_post_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/renewals", path_params={"id": id}, body=body)

    def licensing_post_me_licenses_id_reveal(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/reveal · operationId: licensing_post_me_licenses_id_reveal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/reveal", path_params={"id": id}, body=body)

    def licensing_post_me_licenses_id_rotate(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/rotate · operationId: licensing_post_me_licenses_id_rotate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/rotate", path_params={"id": id}, body=body)

    def licensing_post_me_licenses_id_support_mandate(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/me/licenses/{id}/support-mandate · operationId: licensing_post_me_licenses_id_support_mandate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/licenses/{id}/support-mandate", path_params={"id": id}, body=body)

    def licensing_get_me_licenses_id_versions(self, id: str) -> object:
        """GET /api/v1/licensing/me/licenses/{id}/versions · operationId: licensing_get_me_licenses_id_versions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/licenses/{id}/versions", path_params={"id": id})

    def licensing_get_me_managed_products(self) -> object:
        """GET /api/v1/licensing/me/managed-products · operationId: licensing_get_me_managed_products · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/managed-products")

    def licensing_get_me_products_productId_guides(self, productId: str, query: Any = None) -> object:
        """GET /api/v1/licensing/me/products/{productId}/guides · operationId: licensing_get_me_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/products/{productId}/guides", path_params={"productId": productId}, query=query)

    def licensing_get_me_team_seats(self) -> object:
        """GET /api/v1/licensing/me/team-seats · operationId: licensing_get_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/team-seats")

    def licensing_post_me_team_seats(self, body: object) -> object:
        """POST /api/v1/licensing/me/team-seats · operationId: licensing_post_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/team-seats", body=body)

    def licensing_get_me_transfers(self) -> object:
        """GET /api/v1/licensing/me/transfers · operationId: licensing_get_me_transfers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/me/transfers")

    def licensing_post_me_transfers(self, body: object) -> object:
        """POST /api/v1/licensing/me/transfers · operationId: licensing_post_me_transfers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/me/transfers", body=body)

    def licensing_get_products_productId_guides(self, productId: str, query: Any = None) -> object:
        """GET /api/v1/licensing/products/{productId}/guides · operationId: licensing_get_products_productId_guides · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/licensing/products/{productId}/guides", path_params={"productId": productId}, query=query)

    def licensing_get_products_productId_plans(self, productId: str) -> object:
        """GET /api/v1/licensing/products/{productId}/plans · operationId: licensing_get_products_productId_plans · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/licensing/products/{productId}/plans", path_params={"productId": productId})

    def licensing_get_products_productId_support_ratings(self, productId: str) -> object:
        """GET /api/v1/licensing/products/{productId}/support-ratings · operationId: licensing_get_products_productId_support_ratings · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/licensing/products/{productId}/support-ratings", path_params={"productId": productId})

    def licensing_post_public_verify(self, body: object) -> object:
        """POST /api/v1/licensing/public/verify · operationId: licensing_post_public_verify · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/licensing/public/verify", body=body)

    def licensing_get_tickets(self) -> object:
        """GET /api/v1/licensing/tickets · operationId: licensing_get_tickets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/tickets")

    def licensing_get_tickets_ticketId(self, ticketId: str) -> object:
        """GET /api/v1/licensing/tickets/{ticketId} · operationId: licensing_get_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/tickets/{ticketId}", path_params={"ticketId": ticketId})

    def licensing_post_tickets_ticketId_attachments(self, ticketId: str) -> object:
        """POST /api/v1/licensing/tickets/{ticketId}/attachments · operationId: licensing_post_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/tickets/{ticketId}/attachments", path_params={"ticketId": ticketId})

    def licensing_post_tickets_ticketId_attachments_attachmentId_access(self, ticketId: str, attachmentId: str) -> object:
        """POST /api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access", path_params={"ticketId": ticketId, "attachmentId": attachmentId})

    def licensing_post_tickets_ticketId_rating(self, ticketId: str, body: object) -> object:
        """POST /api/v1/licensing/tickets/{ticketId}/rating · operationId: licensing_post_tickets_ticketId_rating · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/tickets/{ticketId}/rating", path_params={"ticketId": ticketId}, body=body)

    def licensing_post_tickets_ticketId_replies(self, ticketId: str, body: object) -> object:
        """POST /api/v1/licensing/tickets/{ticketId}/replies · operationId: licensing_post_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/tickets/{ticketId}/replies", path_params={"ticketId": ticketId}, body=body)

    def licensing_post_updates_check(self, body: object) -> object:
        """POST /api/v1/licensing/updates/check · operationId: licensing_post_updates_check · signed installation request only (installation signing not included in the generic client)"""
        return self._client.request("POST", "/api/v1/licensing/updates/check", body=body)

    def licensing_get_vendor_licenses(self) -> object:
        """GET /api/v1/licensing/vendor/licenses · operationId: licensing_get_vendor_licenses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/licenses")

    def licensing_post_vendor_licenses_id_actions(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/licenses/{id}/actions · operationId: licensing_post_vendor_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/licenses/{id}/actions", path_params={"id": id}, body=body)

    def licensing_get_vendor_licenses_id_activations(self, id: str) -> object:
        """GET /api/v1/licensing/vendor/licenses/{id}/activations · operationId: licensing_get_vendor_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/licenses/{id}/activations", path_params={"id": id})

    def licensing_get_vendor_licenses_id_events(self, id: str) -> object:
        """GET /api/v1/licensing/vendor/licenses/{id}/events · operationId: licensing_get_vendor_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/licenses/{id}/events", path_params={"id": id})

    def licensing_post_vendor_licenses_id_extensions(self, id: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/licenses/{id}/extensions · operationId: licensing_post_vendor_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/licenses/{id}/extensions", path_params={"id": id}, body=body)

    def licensing_post_vendor_plans_planId_revisions(self, planId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/plans/{planId}/revisions · operationId: licensing_post_vendor_plans_planId_revisions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/plans/{planId}/revisions", path_params={"planId": planId}, body=body)

    def licensing_post_vendor_plans_planId_revisions_revision_state(self, planId: str, revision: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state · operationId: licensing_post_vendor_plans_planId_revisions_revision_state · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state", path_params={"planId": planId, "revision": revision}, body=body)

    def licensing_get_vendor_products(self) -> object:
        """GET /api/v1/licensing/vendor/products · operationId: licensing_get_vendor_products · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products")

    def licensing_get_vendor_products_productId_agreements(self, productId: str, query: Any = None) -> object:
        """GET /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_get_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products/{productId}/agreements", path_params={"productId": productId}, query=query)

    def licensing_post_vendor_products_productId_agreements(self, productId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_post_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/products/{productId}/agreements", path_params={"productId": productId}, body=body)

    def licensing_get_vendor_products_productId_branding(self, productId: str, query: Any = None) -> object:
        """GET /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_get_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products/{productId}/branding", path_params={"productId": productId}, query=query)

    def licensing_post_vendor_products_productId_branding(self, productId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_post_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/products/{productId}/branding", path_params={"productId": productId}, body=body)

    def licensing_get_vendor_products_productId_guides(self, productId: str, query: Any = None) -> object:
        """GET /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_get_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products/{productId}/guides", path_params={"productId": productId}, query=query)

    def licensing_post_vendor_products_productId_guides(self, productId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_post_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/products/{productId}/guides", path_params={"productId": productId}, body=body)

    def licensing_get_vendor_products_productId_plans(self, productId: str) -> object:
        """GET /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_get_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products/{productId}/plans", path_params={"productId": productId})

    def licensing_post_vendor_products_productId_plans(self, productId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_post_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/products/{productId}/plans", path_params={"productId": productId}, body=body)

    def licensing_get_vendor_products_productId_versions(self, productId: str) -> object:
        """GET /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_get_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products/{productId}/versions", path_params={"productId": productId})

    def licensing_post_vendor_products_productId_versions(self, productId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_post_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/products/{productId}/versions", path_params={"productId": productId}, body=body)

    def licensing_get_vendor_products_productId_webhooks(self, productId: str, query: Any = None) -> object:
        """GET /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_get_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/products/{productId}/webhooks", path_params={"productId": productId}, query=query)

    def licensing_post_vendor_products_productId_webhooks(self, productId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_post_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/products/{productId}/webhooks", path_params={"productId": productId}, body=body)

    def licensing_get_vendor_reports(self, query: Any = None) -> object:
        """GET /api/v1/licensing/vendor/reports · operationId: licensing_get_vendor_reports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/reports", query=query)

    def licensing_get_vendor_tickets(self) -> object:
        """GET /api/v1/licensing/vendor/tickets · operationId: licensing_get_vendor_tickets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/tickets")

    def licensing_get_vendor_tickets_ticketId(self, ticketId: str) -> object:
        """GET /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_get_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/licensing/vendor/tickets/{ticketId}", path_params={"ticketId": ticketId})

    def licensing_patch_vendor_tickets_ticketId(self, ticketId: str, body: object) -> object:
        """PATCH /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_patch_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/licensing/vendor/tickets/{ticketId}", path_params={"ticketId": ticketId}, body=body)

    def licensing_post_vendor_tickets_ticketId_attachments(self, ticketId: str) -> object:
        """POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments · operationId: licensing_post_vendor_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/attachments", path_params={"ticketId": ticketId})

    def licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access(self, ticketId: str, attachmentId: str) -> object:
        """POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access", path_params={"ticketId": ticketId, "attachmentId": attachmentId})

    def licensing_post_vendor_tickets_ticketId_replies(self, ticketId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/tickets/{ticketId}/replies · operationId: licensing_post_vendor_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/replies", path_params={"ticketId": ticketId}, body=body)

    def licensing_put_vendor_versions_versionId_package(self, versionId: str) -> object:
        """PUT /api/v1/licensing/vendor/versions/{versionId}/package · operationId: licensing_put_vendor_versions_versionId_package · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/licensing/vendor/versions/{versionId}/package", path_params={"versionId": versionId})

    def licensing_post_vendor_versions_versionId_publish(self, versionId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/versions/{versionId}/publish · operationId: licensing_post_vendor_versions_versionId_publish · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/versions/{versionId}/publish", path_params={"versionId": versionId}, body=body)

    def licensing_post_vendor_versions_versionId_restore(self, versionId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/versions/{versionId}/restore · operationId: licensing_post_vendor_versions_versionId_restore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/versions/{versionId}/restore", path_params={"versionId": versionId}, body=body)

    def licensing_post_vendor_versions_versionId_withdraw(self, versionId: str, body: object) -> object:
        """POST /api/v1/licensing/vendor/versions/{versionId}/withdraw · operationId: licensing_post_vendor_versions_versionId_withdraw · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/vendor/versions/{versionId}/withdraw", path_params={"versionId": versionId}, body=body)

    def licensing_post_verify(self, body: object) -> object:
        """POST /api/v1/licensing/verify · operationId: licensing_post_verify · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/licensing/verify", body=body)

    def livestream_listStreams(self) -> object:
        """GET /api/v1/livestreams · operationId: livestream_listStreams · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/livestreams")

    def livestream_createStream(self, body: object) -> object:
        """POST /api/v1/livestreams · operationId: livestream_createStream · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/livestreams", body=body)

    def livestream_getStream(self, id: str) -> object:
        """GET /api/v1/livestreams/{id} · operationId: livestream_getStream · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/livestreams/{id}", path_params={"id": id})

    def livestream_updateStream(self, id: str, body: object) -> object:
        """PUT /api/v1/livestreams/{id} · operationId: livestream_updateStream · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/livestreams/{id}", path_params={"id": id}, body=body)

    def livestream_getStreamChat(self, id: str) -> object:
        """GET /api/v1/livestreams/{id}/chat · operationId: livestream_getStreamChat · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/livestreams/{id}/chat", path_params={"id": id})

    def livestream_joinStreamChat(self, id: str, body: object) -> object:
        """POST /api/v1/livestreams/{id}/chat/join · operationId: livestream_joinStreamChat · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/livestreams/{id}/chat/join", path_params={"id": id}, body=body)

    def livestream_endStream(self, id: str, body: object) -> object:
        """POST /api/v1/livestreams/{id}/end · operationId: livestream_endStream · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/livestreams/{id}/end", path_params={"id": id}, body=body)

    def livestream_getStreamIngest(self, id: str) -> object:
        """GET /api/v1/livestreams/{id}/ingest · operationId: livestream_getStreamIngest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/livestreams/{id}/ingest", path_params={"id": id})

    def livestream_startStream(self, id: str, body: object) -> object:
        """POST /api/v1/livestreams/{id}/start · operationId: livestream_startStream · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/livestreams/{id}/start", path_params={"id": id}, body=body)

    def livestream_recordStreamView(self, id: str, body: object) -> object:
        """POST /api/v1/livestreams/{id}/view · operationId: livestream_recordStreamView · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/livestreams/{id}/view", path_params={"id": id}, body=body)

    def livestream_vendorStreams(self) -> object:
        """GET /api/v1/livestreams/vendor/my · operationId: livestream_vendorStreams · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/livestreams/vendor/my")

    def localization_context(self) -> object:
        """GET /api/v1/localization/context · operationId: localization_context · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/context")

    def localization_countries(self) -> object:
        """GET /api/v1/localization/countries · operationId: localization_countries · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/countries")

    def localization_listCurrencies(self) -> object:
        """GET /api/v1/localization/currencies · operationId: localization_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/currencies")

    def localization_displayCurrencies(self) -> object:
        """GET /api/v1/localization/display-currencies · operationId: localization_displayCurrencies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/display-currencies")

    def localization_upsertFx(self, body: object) -> object:
        """POST /api/v1/localization/fx · operationId: localization_upsertFx · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/localization/fx", body=body)

    def localization_convert(self) -> object:
        """GET /api/v1/localization/fx/convert · operationId: localization_convert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/fx/convert")

    def localization_holidays(self) -> object:
        """GET /api/v1/localization/holidays · operationId: localization_holidays · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/holidays")

    def localization_listLanguages(self) -> object:
        """GET /api/v1/localization/languages · operationId: localization_listLanguages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/languages")

    def localization_createLanguage(self, body: object) -> object:
        """POST /api/v1/localization/languages · operationId: localization_createLanguage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/localization/languages", body=body)

    def localization_prices(self, body: object) -> object:
        """POST /api/v1/localization/prices · operationId: localization_prices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/localization/prices", body=body)

    def localization_ratesHealth(self) -> object:
        """GET /api/v1/localization/rates/health · operationId: localization_ratesHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/rates/health")

    def localization_checkRestriction(self, country: str, type: str) -> object:
        """GET /api/v1/localization/restrictions/{country}/{type} · operationId: localization_checkRestriction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/localization/restrictions/{country}/{type}", path_params={"country": country, "type": type})

    def location_analytics(self) -> object:
        """GET /api/v1/locations/admin/analytics · operationId: location_analytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/admin/analytics")

    def location_adminUpsertCountry(self, body: object) -> object:
        """POST /api/v1/locations/admin/countries · operationId: location_adminUpsertCountry · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/locations/admin/countries", body=body)

    def location_adminToggleCountry(self, iso2: str, field: str, body: object) -> object:
        """PUT /api/v1/locations/admin/countries/{iso2}/{field} · operationId: location_adminToggleCountry · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/locations/admin/countries/{iso2}/{field}", path_params={"iso2": iso2, "field": field}, body=body)

    def location_listCountries(self) -> object:
        """GET /api/v1/locations/countries · operationId: location_listCountries · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/countries")

    def location_listStates(self, countryId: str) -> object:
        """GET /api/v1/locations/countries/{countryId}/states · operationId: location_listStates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/countries/{countryId}/states", path_params={"countryId": countryId})

    def location_getMyDefaults(self) -> object:
        """GET /api/v1/locations/defaults · operationId: location_getMyDefaults · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/defaults")

    def location_updateMyDefaults(self, body: object) -> object:
        """PUT /api/v1/locations/defaults · operationId: location_updateMyDefaults · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/locations/defaults", body=body)

    def location_detect(self) -> object:
        """GET /api/v1/locations/detect · operationId: location_detect · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/detect")

    def location_geoStatus(self) -> object:
        """GET /api/v1/locations/geo/status · operationId: location_geoStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/geo/status")

    def location_getDisplayLocations(self, productId: str) -> object:
        """GET /api/v1/locations/products/{productId}/display · operationId: location_getDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/products/{productId}/display", path_params={"productId": productId})

    def location_setDisplayLocations(self, productId: str, body: object) -> object:
        """PUT /api/v1/locations/products/{productId}/display · operationId: location_setDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/locations/products/{productId}/display", path_params={"productId": productId}, body=body)

    def location_getRegionPricing(self, productId: str) -> object:
        """GET /api/v1/locations/products/{productId}/region-pricing · operationId: location_getRegionPricing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/products/{productId}/region-pricing", path_params={"productId": productId})

    def location_setShippingLocations(self, productId: str, body: object) -> object:
        """PUT /api/v1/locations/products/{productId}/shipping · operationId: location_setShippingLocations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/locations/products/{productId}/shipping", path_params={"productId": productId}, body=body)

    def location_setRegionPricing(self, body: object) -> object:
        """POST /api/v1/locations/region-pricing · operationId: location_setRegionPricing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/locations/region-pricing", body=body)

    def location_resolve(self) -> object:
        """GET /api/v1/locations/resolve · operationId: location_resolve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/resolve")

    def location_reverse(self) -> object:
        """GET /api/v1/locations/reverse · operationId: location_reverse · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/reverse")

    def location_search(self) -> object:
        """GET /api/v1/locations/search · operationId: location_search · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/search")

    def location_listCities(self, stateId: str) -> object:
        """GET /api/v1/locations/states/{stateId}/cities · operationId: location_listCities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/locations/states/{stateId}/cities", path_params={"stateId": stateId})

    def logisticsNetwork_listCouriers(self) -> object:
        """GET /api/v1/logistics/couriers · operationId: logisticsNetwork_listCouriers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/logistics/couriers")

    def logisticsNetwork_createCourier(self, body: object) -> object:
        """POST /api/v1/logistics/couriers · operationId: logisticsNetwork_createCourier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/logistics/couriers", body=body)

    def logisticsNetwork_createRoute(self, body: object) -> object:
        """POST /api/v1/logistics/routes · operationId: logisticsNetwork_createRoute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/logistics/routes", body=body)

    def lowCode_listApps(self) -> object:
        """GET /api/v1/low-code/apps · operationId: lowCode_listApps · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/low-code/apps")

    def lowCode_createApp(self, body: object) -> object:
        """POST /api/v1/low-code/apps · operationId: lowCode_createApp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/low-code/apps", body=body)

    def lowCode_addEndpoint(self, body: object) -> object:
        """POST /api/v1/low-code/endpoints · operationId: lowCode_addEndpoint · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/low-code/endpoints", body=body)

    def lowCode_addObject(self, body: object) -> object:
        """POST /api/v1/low-code/objects · operationId: lowCode_addObject · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/low-code/objects", body=body)

    def lowCode_addPage(self, body: object) -> object:
        """POST /api/v1/low-code/pages · operationId: lowCode_addPage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/low-code/pages", body=body)

    def loyalty_getAccount(self) -> object:
        """GET /api/v1/loyalty/account · operationId: loyalty_getAccount · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/loyalty/account")

    def loyalty_redeem(self, body: object) -> object:
        """POST /api/v1/loyalty/redeem · operationId: loyalty_redeem · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/loyalty/redeem", body=body)

    def loyalty_listTransactions(self) -> object:
        """GET /api/v1/loyalty/transactions · operationId: loyalty_listTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/loyalty/transactions")

    def marketplaceGovernance_listReviewCases(self) -> object:
        """GET /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_listReviewCases · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/marketplace-governance/review-cases")

    def marketplaceGovernance_createReviewCase(self, body: object) -> object:
        """POST /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_createReviewCase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplace-governance/review-cases", body=body)

    def marketplaceGovernance_resolveReviewCase(self, id: str, body: object) -> object:
        """POST /api/v1/marketplace-governance/review-cases/{id}/resolve · operationId: marketplaceGovernance_resolveReviewCase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplace-governance/review-cases/{id}/resolve", path_params={"id": id}, body=body)

    def marketplaceRfq_adminListRfqs(self) -> object:
        """GET /api/v1/marketplace/rfq · operationId: marketplaceRfq_adminListRfqs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/marketplace/rfq")

    def marketplaceRfq_createRfq(self, body: object) -> object:
        """POST /api/v1/marketplace/rfq · operationId: marketplaceRfq_createRfq · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplace/rfq", body=body)

    def marketplaceRfq_getRfq(self, id: str) -> object:
        """GET /api/v1/marketplace/rfq/{id} · operationId: marketplaceRfq_getRfq · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/marketplace/rfq/{id}", path_params={"id": id})

    def marketplaceRfq_closeRfq(self, id: str, body: object) -> object:
        """POST /api/v1/marketplace/rfq/{id}/close · operationId: marketplaceRfq_closeRfq · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplace/rfq/{id}/close", path_params={"id": id}, body=body)

    def marketplaceRfq_submitQuote(self, id: str, body: object) -> object:
        """POST /api/v1/marketplace/rfq/{id}/quotes · operationId: marketplaceRfq_submitQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplace/rfq/{id}/quotes", path_params={"id": id}, body=body)

    def marketplaceRfq_myRfqs(self) -> object:
        """GET /api/v1/marketplace/rfq/mine · operationId: marketplaceRfq_myRfqs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/marketplace/rfq/mine")

    def marketplaceRfq_acceptQuote(self, quoteId: str, body: object) -> object:
        """POST /api/v1/marketplace/rfq/quotes/{quoteId}/accept · operationId: marketplaceRfq_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplace/rfq/quotes/{quoteId}/accept", path_params={"quoteId": quoteId}, body=body)

    def marketplaceRfq_myQuotes(self) -> object:
        """GET /api/v1/marketplace/rfq/quotes/mine · operationId: marketplaceRfq_myQuotes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/marketplace/rfq/quotes/mine")

    def marketplaceFederation_listMarketplaces(self) -> object:
        """GET /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_listMarketplaces · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/marketplaces/marketplaces")

    def marketplaceFederation_createMarketplace(self, body: object) -> object:
        """POST /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_createMarketplace · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplaces/marketplaces", body=body)

    def marketplaceFederation_addRegion(self, id: str, body: object) -> object:
        """POST /api/v1/marketplaces/marketplaces/{id}/regions · operationId: marketplaceFederation_addRegion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/marketplaces/marketplaces/{id}/regions", path_params={"id": id}, body=body)

    def masterData_listDuplicates(self) -> object:
        """GET /api/v1/master-data/duplicates · operationId: masterData_listDuplicates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/master-data/duplicates")

    def masterData_recordDuplicate(self, body: object) -> object:
        """POST /api/v1/master-data/duplicates · operationId: masterData_recordDuplicate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/master-data/duplicates", body=body)

    def masterData_createMerge(self, body: object) -> object:
        """POST /api/v1/master-data/merge-requests · operationId: masterData_createMerge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/master-data/merge-requests", body=body)

    def masterData_approveMerge(self, id: str, body: object) -> object:
        """POST /api/v1/master-data/merge-requests/{id}/approve · operationId: masterData_approveMerge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/master-data/merge-requests/{id}/approve", path_params={"id": id}, body=body)

    def masterData_updateQuality(self, body: object) -> object:
        """POST /api/v1/master-data/quality · operationId: masterData_updateQuality · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/master-data/quality", body=body)

    def masterData_listRecords(self) -> object:
        """GET /api/v1/master-data/records · operationId: masterData_listRecords · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/master-data/records")

    def masterData_createRecord(self, body: object) -> object:
        """POST /api/v1/master-data/records · operationId: masterData_createRecord · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/master-data/records", body=body)

    def maturityModel_listAssessments(self) -> object:
        """GET /api/v1/maturity/assessments · operationId: maturityModel_listAssessments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/maturity/assessments")

    def maturityModel_createAssessment(self, body: object) -> object:
        """POST /api/v1/maturity/assessments · operationId: maturityModel_createAssessment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/maturity/assessments", body=body)

    def maturityModel_listDimensions(self) -> object:
        """GET /api/v1/maturity/dimensions · operationId: maturityModel_listDimensions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/maturity/dimensions")

    def maturityModel_upsertDimension(self, body: object) -> object:
        """POST /api/v1/maturity/dimensions · operationId: maturityModel_upsertDimension · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/maturity/dimensions", body=body)

    def mobility_get_catalog(self) -> object:
        """GET /api/v1/mobility/catalog · operationId: mobility_get_catalog · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/mobility/catalog")

    def mobility_get_categories(self) -> object:
        """GET /api/v1/mobility/categories · operationId: mobility_get_categories · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/mobility/categories")

    def mobility_get_listings(self) -> object:
        """GET /api/v1/mobility/listings · operationId: mobility_get_listings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/mobility/listings")

    def mobility_post_listings(self, body: object) -> object:
        """POST /api/v1/mobility/listings · operationId: mobility_post_listings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/mobility/listings", body=body)

    def mobility_get_products_id(self, id: str) -> object:
        """GET /api/v1/mobility/products/{id} · operationId: mobility_get_products_id · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/mobility/products/{id}", path_params={"id": id})

    def mobility_get_search(self) -> object:
        """GET /api/v1/mobility/search · operationId: mobility_get_search · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/mobility/search")

    def monetization_adminListBanners(self) -> object:
        """GET /api/v1/monetization/admin/banners · operationId: monetization_adminListBanners · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/monetization/admin/banners")

    def monetization_createBanner(self, body: object) -> object:
        """POST /api/v1/monetization/admin/banners · operationId: monetization_createBanner · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/monetization/admin/banners", body=body)

    def monetization_deleteBanner(self, id: str) -> object:
        """DELETE /api/v1/monetization/admin/banners/{id} · operationId: monetization_deleteBanner · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/monetization/admin/banners/{id}", path_params={"id": id})

    def monetization_adminListCards(self) -> object:
        """GET /api/v1/monetization/admin/promotions · operationId: monetization_adminListCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/monetization/admin/promotions")

    def monetization_createCard(self, body: object) -> object:
        """POST /api/v1/monetization/admin/promotions · operationId: monetization_createCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/monetization/admin/promotions", body=body)

    def monetization_updateCard(self, id: str, body: object) -> object:
        """PUT /api/v1/monetization/admin/promotions/{id} · operationId: monetization_updateCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/monetization/admin/promotions/{id}", path_params={"id": id}, body=body)

    def monetization_removeCard(self, id: str) -> object:
        """DELETE /api/v1/monetization/admin/promotions/{id} · operationId: monetization_removeCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/monetization/admin/promotions/{id}", path_params={"id": id})

    def monetization_uploadCardImage(self, body: object) -> object:
        """POST /api/v1/monetization/admin/promotions/media · operationId: monetization_uploadCardImage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/monetization/admin/promotions/media", body=body)

    def monetization_reorderCards(self, body: object) -> object:
        """PUT /api/v1/monetization/admin/promotions/order · operationId: monetization_reorderCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/monetization/admin/promotions/order", body=body)

    def monetization_previewCards(self) -> object:
        """GET /api/v1/monetization/admin/promotions/preview · operationId: monetization_previewCards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/monetization/admin/promotions/preview")

    def monetization_listBanners(self) -> object:
        """GET /api/v1/monetization/banners · operationId: monetization_listBanners · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/monetization/banners")

    def monetization_listFeatured(self) -> object:
        """GET /api/v1/monetization/featured · operationId: monetization_listFeatured · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/monetization/featured")

    def monetization_createFeatured(self, body: object) -> object:
        """POST /api/v1/monetization/featured · operationId: monetization_createFeatured · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/monetization/featured", body=body)

    def monetization_quoteFeatured(self, body: object) -> object:
        """POST /api/v1/monetization/featured/quote · operationId: monetization_quoteFeatured · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/monetization/featured/quote", body=body)

    def monetization_listCards(self) -> object:
        """GET /api/v1/monetization/promotions · operationId: monetization_listCards · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/monetization/promotions")

    def newsletter_createCampaign(self, body: object) -> object:
        """POST /api/v1/newsletters/campaigns · operationId: newsletter_createCampaign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/newsletters/campaigns", body=body)

    def newsletter_sendCampaign(self, id: str, body: object) -> object:
        """POST /api/v1/newsletters/campaigns/{id}/send · operationId: newsletter_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/newsletters/campaigns/{id}/send", path_params={"id": id}, body=body)

    def newsletter_preview(self, body: object) -> object:
        """POST /api/v1/newsletters/preview · operationId: newsletter_preview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/newsletters/preview", body=body)

    def newsletter_subscribers(self) -> object:
        """GET /api/v1/newsletters/subscribers · operationId: newsletter_subscribers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/newsletters/subscribers")

    def newsletter_getSubscription(self) -> object:
        """GET /api/v1/newsletters/subscription · operationId: newsletter_getSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/newsletters/subscription")

    def newsletter_setSubscription(self, body: object) -> object:
        """PUT /api/v1/newsletters/subscription · operationId: newsletter_setSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/newsletters/subscription", body=body)

    def newsletter_listTemplates(self) -> object:
        """GET /api/v1/newsletters/templates · operationId: newsletter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/newsletters/templates")

    def newsletter_saveTemplate(self, body: object) -> object:
        """POST /api/v1/newsletters/templates · operationId: newsletter_saveTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/newsletters/templates", body=body)

    def newsletter_saveTemplate_2(self, name: str, body: object) -> object:
        """PUT /api/v1/newsletters/templates/{name} · operationId: newsletter_saveTemplate_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/newsletters/templates/{name}", path_params={"name": name}, body=body)

    def newsletter_deleteTemplate(self, name: str) -> object:
        """DELETE /api/v1/newsletters/templates/{name} · operationId: newsletter_deleteTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/newsletters/templates/{name}", path_params={"name": name})

    def nigerianService_adminCertificationReport(self) -> object:
        """GET /api/v1/ng/admin/certification · operationId: nigerianService_adminCertificationReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/certification")

    def nigerianService_adminProviderRefund(self, id: str, body: object) -> object:
        """POST /api/v1/ng/admin/orders/{id}/provider-refund · operationId: nigerianService_adminProviderRefund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/orders/{id}/provider-refund", path_params={"id": id}, body=body)

    def nigerianService_adminProviderHealth(self) -> object:
        """GET /api/v1/ng/admin/provider-health · operationId: nigerianService_adminProviderHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/provider-health")

    def nigerianService_adminRunHealthRollup(self, body: object) -> object:
        """POST /api/v1/ng/admin/provider-health/rollup · operationId: nigerianService_adminRunHealthRollup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/provider-health/rollup", body=body)

    def nigerianService_adminGetAiraloConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminGetAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/airalo")

    def nigerianService_adminSaveAiraloConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminSaveAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/airalo", body=body)

    def nigerianService_adminTestAiralo(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/airalo/test · operationId: nigerianService_adminTestAiralo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/airalo/test", body=body)

    def nigerianService_adminGetGdsConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminGetGdsConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/gds")

    def nigerianService_adminSaveGdsConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminSaveGdsConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/gds", body=body)

    def nigerianService_adminTestGds(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/gds/test · operationId: nigerianService_adminTestGds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/gds/test", body=body)

    def nigerianService_adminGetHerosmsConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminGetHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/herosms")

    def nigerianService_adminSaveHerosmsConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminSaveHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/herosms", body=body)

    def nigerianService_adminTestHerosms(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/herosms/test · operationId: nigerianService_adminTestHerosms · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/herosms/test", body=body)

    def nigerianService_adminGetReloadlyConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminGetReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/reloadly")

    def nigerianService_adminSaveReloadlyConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminSaveReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/reloadly", body=body)

    def nigerianService_adminTestReloadly(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/reloadly/test · operationId: nigerianService_adminTestReloadly · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/reloadly/test", body=body)

    def nigerianService_adminGetTruphoneConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminGetTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/truphone")

    def nigerianService_adminSaveTruphoneConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminSaveTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/truphone", body=body)

    def nigerianService_adminTestTruphone(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/truphone/test · operationId: nigerianService_adminTestTruphone · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/truphone/test", body=body)

    def nigerianService_adminGetTwilioConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminGetTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/twilio")

    def nigerianService_adminSaveTwilioConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminSaveTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/twilio", body=body)

    def nigerianService_adminTestTwilio(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/twilio/test · operationId: nigerianService_adminTestTwilio · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/twilio/test", body=body)

    def nigerianService_adminGetVonageConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminGetVonageConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/vonage")

    def nigerianService_adminSaveVonageConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminSaveVonageConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/vonage", body=body)

    def nigerianService_adminTestVonage(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/vonage/test · operationId: nigerianService_adminTestVonage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/vonage/test", body=body)

    def nigerianService_adminGetVtpassConfig(self) -> object:
        """GET /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminGetVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/vtpass")

    def nigerianService_adminSaveVtpassConfig(self, body: object) -> object:
        """PUT /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminSaveVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/providers/vtpass", body=body)

    def nigerianService_adminTestVtpass(self, body: object) -> object:
        """POST /api/v1/ng/admin/providers/vtpass/test · operationId: nigerianService_adminTestVtpass · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/providers/vtpass/test", body=body)

    def nigerianService_adminVtpassVariations(self) -> object:
        """GET /api/v1/ng/admin/providers/vtpass/variations · operationId: nigerianService_adminVtpassVariations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/providers/vtpass/variations")

    def nigerianService_adminReconciliationDashboard(self) -> object:
        """GET /api/v1/ng/admin/reconciliation · operationId: nigerianService_adminReconciliationDashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/reconciliation")

    def nigerianService_adminRunReconciliation(self, body: object) -> object:
        """POST /api/v1/ng/admin/reconciliation/run · operationId: nigerianService_adminRunReconciliation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/admin/reconciliation/run", body=body)

    def nigerianService_adminListCatalog(self) -> object:
        """GET /api/v1/ng/admin/services · operationId: nigerianService_adminListCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/services")

    def nigerianService_adminUpsertCatalog(self, body: object) -> object:
        """PUT /api/v1/ng/admin/services · operationId: nigerianService_adminUpsertCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/ng/admin/services", body=body)

    def nigerianService_adminUsage(self) -> object:
        """GET /api/v1/ng/admin/usage · operationId: nigerianService_adminUsage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/admin/usage")

    def flightBooking_adminListBookings(self) -> object:
        """GET /api/v1/ng/flights/admin/bookings · operationId: flightBooking_adminListBookings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/flights/admin/bookings")

    def flightBooking_listAirlines(self) -> object:
        """GET /api/v1/ng/flights/airlines · operationId: flightBooking_listAirlines · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/flights/airlines")

    def flightBooking_listMyBookings(self) -> object:
        """GET /api/v1/ng/flights/bookings · operationId: flightBooking_listMyBookings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/flights/bookings")

    def flightBooking_createBooking(self, body: object) -> object:
        """POST /api/v1/ng/flights/bookings · operationId: flightBooking_createBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/flights/bookings", body=body)

    def flightBooking_getBooking(self, id: str) -> object:
        """GET /api/v1/ng/flights/bookings/{id} · operationId: flightBooking_getBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/flights/bookings/{id}", path_params={"id": id})

    def flightBooking_cancelBooking(self, id: str, body: object) -> object:
        """POST /api/v1/ng/flights/bookings/{id}/cancel · operationId: flightBooking_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/flights/bookings/{id}/cancel", path_params={"id": id}, body=body)

    def flightBooking_confirmBooking(self, id: str, body: object) -> object:
        """POST /api/v1/ng/flights/bookings/{id}/confirm · operationId: flightBooking_confirmBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/flights/bookings/{id}/confirm", path_params={"id": id}, body=body)

    def flightBooking_payBooking(self, id: str, body: object) -> object:
        """POST /api/v1/ng/flights/bookings/{id}/pay · operationId: flightBooking_payBooking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/flights/bookings/{id}/pay", path_params={"id": id}, body=body)

    def flightBooking_searchFlights(self) -> object:
        """GET /api/v1/ng/flights/search · operationId: flightBooking_searchFlights · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/flights/search")

    def nigerianService_listMyOrders(self) -> object:
        """GET /api/v1/ng/orders · operationId: nigerianService_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/orders")

    def nigerianService_assignNumber(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/assign-number · operationId: nigerianService_assignNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/assign-number", path_params={"id": id}, body=body)

    def nigerianService_esimInstructions(self, id: str) -> object:
        """GET /api/v1/ng/orders/{id}/esim/instructions · operationId: nigerianService_esimInstructions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/orders/{id}/esim/instructions", path_params={"id": id})

    def nigerianService_esimUsage(self, id: str) -> object:
        """GET /api/v1/ng/orders/{id}/esim/usage · operationId: nigerianService_esimUsage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/orders/{id}/esim/usage", path_params={"id": id})

    def nigerianService_orderLogs(self, id: str) -> object:
        """GET /api/v1/ng/orders/{id}/logs · operationId: nigerianService_orderLogs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/orders/{id}/logs", path_params={"id": id})

    def nigerianService_confirmGatewayPayment(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/payment/confirm · operationId: nigerianService_confirmGatewayPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/payment/confirm", path_params={"id": id}, body=body)

    def nigerianService_resumeGatewayService(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/payment/resume · operationId: nigerianService_resumeGatewayService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/payment/resume", path_params={"id": id}, body=body)

    def nigerianService_pollStatus(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/poll · operationId: nigerianService_pollStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/poll", path_params={"id": id}, body=body)

    def nigerianService_releaseNumber(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/release-number · operationId: nigerianService_releaseNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/release-number", path_params={"id": id}, body=body)

    def nigerianService_renewNumber(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/renew-number · operationId: nigerianService_renewNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/renew-number", path_params={"id": id}, body=body)

    def nigerianService_resumeNumber(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/resume-number · operationId: nigerianService_resumeNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/resume-number", path_params={"id": id}, body=body)

    def nigerianService_suspendNumber(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/suspend-number · operationId: nigerianService_suspendNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/suspend-number", path_params={"id": id}, body=body)

    def nigerianService_topUpResource(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/top-up · operationId: nigerianService_topUpResource · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/top-up", path_params={"id": id}, body=body)

    def nigerianService_verifyOtp(self, id: str, body: object) -> object:
        """POST /api/v1/ng/orders/{id}/verify-otp · operationId: nigerianService_verifyOtp · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/orders/{id}/verify-otp", path_params={"id": id}, body=body)

    def nigerianService_listCatalog(self) -> object:
        """GET /api/v1/ng/services · operationId: nigerianService_listCatalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/services")

    def nigerianService_listEsimPackages(self) -> object:
        """GET /api/v1/ng/services/esim/packages · operationId: nigerianService_listEsimPackages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/services/esim/packages")

    def nigerianService_gatewayCheckout(self, body: object) -> object:
        """POST /api/v1/ng/services/gateway-checkout · operationId: nigerianService_gatewayCheckout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/services/gateway-checkout", body=body)

    def nigerianService_searchPhoneNumbers(self) -> object:
        """GET /api/v1/ng/services/phone-numbers/search · operationId: nigerianService_searchPhoneNumbers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/ng/services/phone-numbers/search")

    def nigerianService_purchase(self, body: object) -> object:
        """POST /api/v1/ng/services/purchase · operationId: nigerianService_purchase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/services/purchase", body=body)

    def nigerianService_quote(self, body: object) -> object:
        """POST /api/v1/ng/services/quote · operationId: nigerianService_quote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/services/quote", body=body)

    def nigerianService_verifyVtpassDestination(self, body: object) -> object:
        """POST /api/v1/ng/services/vtpass/verify · operationId: nigerianService_verifyVtpassDestination · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/services/vtpass/verify", body=body)

    def nigerianService_providerWebhook(self, provider: str, body: object) -> object:
        """POST /api/v1/ng/webhooks/{provider} · operationId: nigerianService_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/ng/webhooks/{provider}", path_params={"provider": provider}, body=body)

    def notificationCenter_inbox(self) -> object:
        """GET /api/v1/notification-center/inbox · operationId: notificationCenter_inbox · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notification-center/inbox")

    def notificationCenter_markRead(self, notificationId: str, body: object) -> object:
        """POST /api/v1/notification-center/inbox/{notificationId}/read · operationId: notificationCenter_markRead · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notification-center/inbox/{notificationId}/read", path_params={"notificationId": notificationId}, body=body)

    def notificationCenter_listTemplates(self) -> object:
        """GET /api/v1/notification-center/templates · operationId: notificationCenter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notification-center/templates")

    def notificationCenter_createTemplate(self, body: object) -> object:
        """POST /api/v1/notification-center/templates · operationId: notificationCenter_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notification-center/templates", body=body)

    def notificationCenter_timeline(self, entityType: str, entityId: str) -> object:
        """GET /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_timeline · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notification-center/timeline/{entityType}/{entityId}", path_params={"entityType": entityType, "entityId": entityId})

    def notificationCenter_appendTimeline(self, entityType: str, entityId: str, body: object) -> object:
        """POST /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_appendTimeline · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notification-center/timeline/{entityType}/{entityId}", path_params={"entityType": entityType, "entityId": entityId}, body=body)

    def notification_getMyNotifications(self) -> object:
        """GET /api/v1/notifications · operationId: notification_getMyNotifications · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notifications")

    def notification_deleteNotification(self, id: str) -> object:
        """DELETE /api/v1/notifications/{id} · operationId: notification_deleteNotification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/notifications/{id}", path_params={"id": id})

    def notification_archive(self, id: str, body: object) -> object:
        """POST /api/v1/notifications/{id}/archive · operationId: notification_archive · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/{id}/archive", path_params={"id": id}, body=body)

    def notification_markRead_2(self, id: str, body: object) -> object:
        """POST /api/v1/notifications/{id}/read · operationId: notification_markRead_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/{id}/read", path_params={"id": id}, body=body)

    def notification_markRead(self, id: str, body: object) -> object:
        """PUT /api/v1/notifications/{id}/read · operationId: notification_markRead · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/notifications/{id}/read", path_params={"id": id}, body=body)

    def notification_unarchive(self, id: str, body: object) -> object:
        """POST /api/v1/notifications/{id}/unarchive · operationId: notification_unarchive · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/{id}/unarchive", path_params={"id": id}, body=body)

    def notification_archiveAll(self, body: object) -> object:
        """POST /api/v1/notifications/archive-all · operationId: notification_archiveAll · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/archive-all", body=body)

    def notification_history(self) -> object:
        """GET /api/v1/notifications/history · operationId: notification_history · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notifications/history")

    def notification_getPreferences(self) -> object:
        """GET /api/v1/notifications/preferences · operationId: notification_getPreferences · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notifications/preferences")

    def notification_updatePreference(self, body: object) -> object:
        """PUT /api/v1/notifications/preferences · operationId: notification_updatePreference · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/notifications/preferences", body=body)

    def notification_getPushPublicKey(self) -> object:
        """GET /api/v1/notifications/push/public-key · operationId: notification_getPushPublicKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notifications/push/public-key")

    def notification_registerPushSubscription(self, body: object) -> object:
        """POST /api/v1/notifications/push/subscribe · operationId: notification_registerPushSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/push/subscribe", body=body)

    def notification_listPushSubscriptions(self) -> object:
        """GET /api/v1/notifications/push/subscriptions · operationId: notification_listPushSubscriptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/notifications/push/subscriptions")

    def notification_removePushSubscription(self, id: str) -> object:
        """DELETE /api/v1/notifications/push/subscriptions/{id} · operationId: notification_removePushSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/notifications/push/subscriptions/{id}", path_params={"id": id})

    def notification_sendTestPush(self, body: object) -> object:
        """POST /api/v1/notifications/push/test · operationId: notification_sendTestPush · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/push/test", body=body)

    def notification_markAllRead(self, body: object) -> object:
        """POST /api/v1/notifications/read-all · operationId: notification_markAllRead · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/notifications/read-all", body=body)

    def observability_anomalies(self) -> object:
        """GET /api/v1/observability/anomalies · operationId: observability_anomalies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/observability/anomalies")

    def observability_health(self, body: object) -> object:
        """POST /api/v1/observability/health · operationId: observability_health · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/observability/health", body=body)

    def observability_createLog(self, body: object) -> object:
        """POST /api/v1/observability/logs · operationId: observability_createLog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/observability/logs", body=body)

    def observability_get_metrics(self) -> object:
        """GET /api/v1/observability/metrics · operationId: observability_get_metrics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/observability/metrics")

    def observability_createMetric(self, body: object) -> object:
        """POST /api/v1/observability/metrics · operationId: observability_createMetric · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/observability/metrics", body=body)

    def observability_summary(self) -> object:
        """GET /api/v1/observability/summary · operationId: observability_summary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/observability/summary")

    def omnichannel_listChannels(self) -> object:
        """GET /api/v1/omnichannel/channels · operationId: omnichannel_listChannels · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/omnichannel/channels")

    def omnichannel_createChannel(self, body: object) -> object:
        """POST /api/v1/omnichannel/channels · operationId: omnichannel_createChannel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/omnichannel/channels", body=body)

    def omnichannel_syncInventory(self, channelId: str, body: object) -> object:
        """POST /api/v1/omnichannel/channels/{channelId}/inventory-sync · operationId: omnichannel_syncInventory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/omnichannel/channels/{channelId}/inventory-sync", path_params={"channelId": channelId}, body=body)

    def omnichannel_channelOrders_2(self, channelId: str) -> object:
        """GET /api/v1/omnichannel/channels/{channelId}/orders · operationId: omnichannel_channelOrders_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/omnichannel/channels/{channelId}/orders", path_params={"channelId": channelId})

    def omnichannel_channelOrders(self) -> object:
        """GET /api/v1/omnichannel/orders · operationId: omnichannel_channelOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/omnichannel/orders")

    def operations_issueCert(self, body: object) -> object:
        """POST /api/v1/operations/certification/issue · operationId: operations_issueCert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/operations/certification/issue", body=body)

    def operations_myCerts(self) -> object:
        """GET /api/v1/operations/certification/mine · operationId: operations_myCerts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/operations/certification/mine")

    def operations_listPrograms(self) -> object:
        """GET /api/v1/operations/certification/programs · operationId: operations_listPrograms · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/operations/certification/programs")

    def operations_createProgram(self, body: object) -> object:
        """POST /api/v1/operations/certification/programs · operationId: operations_createProgram · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/operations/certification/programs", body=body)

    def operations_listChecks(self) -> object:
        """GET /api/v1/operations/compliance/checks · operationId: operations_listChecks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/operations/compliance/checks")

    def operations_createCheck(self, body: object) -> object:
        """POST /api/v1/operations/compliance/checks · operationId: operations_createCheck · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/operations/compliance/checks", body=body)

    def operations_resolveCheck(self, id: str, body: object) -> object:
        """PUT /api/v1/operations/compliance/checks/{id}/resolve · operationId: operations_resolveCheck · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/operations/compliance/checks/{id}/resolve", path_params={"id": id}, body=body)

    def operations_listProcurement(self) -> object:
        """GET /api/v1/operations/procurement · operationId: operations_listProcurement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/operations/procurement")

    def operations_createProcurement(self, body: object) -> object:
        """POST /api/v1/operations/procurement · operationId: operations_createProcurement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/operations/procurement", body=body)

    def operations_listSuppliers(self) -> object:
        """GET /api/v1/operations/suppliers · operationId: operations_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/operations/suppliers")

    def operations_createSupplier(self, body: object) -> object:
        """POST /api/v1/operations/suppliers · operationId: operations_createSupplier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/operations/suppliers", body=body)

    def operations_listTax(self) -> object:
        """GET /api/v1/operations/tax/rules · operationId: operations_listTax · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/operations/tax/rules")

    def operations_upsertTax(self, body: object) -> object:
        """POST /api/v1/operations/tax/rules · operationId: operations_upsertTax · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/operations/tax/rules", body=body)

    def order_listOrders(self) -> object:
        """GET /api/v1/orders · operationId: order_listOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/orders")

    def order_createOrder(self, body: object) -> object:
        """POST /api/v1/orders · operationId: order_createOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/orders", body=body)

    def order_getOrder(self, id: str) -> object:
        """GET /api/v1/orders/{id} · operationId: order_getOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/orders/{id}", path_params={"id": id})

    def order_cancelOrder(self, id: str, body: object) -> object:
        """POST /api/v1/orders/{id}/cancel · operationId: order_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/orders/{id}/cancel", path_params={"id": id}, body=body)

    def order_confirmOrderDelivery(self, id: str, body: object) -> object:
        """POST /api/v1/orders/{id}/confirm-delivery · operationId: order_confirmOrderDelivery · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/orders/{id}/confirm-delivery", path_params={"id": id}, body=body)

    def order_getOrderReceipt(self, id: str) -> object:
        """GET /api/v1/orders/{id}/receipt · operationId: order_getOrderReceipt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/orders/{id}/receipt", path_params={"id": id})

    def order_updateOrderStatus(self, id: str, body: object) -> object:
        """PUT /api/v1/orders/{id}/status · operationId: order_updateOrderStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/orders/{id}/status", path_params={"id": id}, body=body)

    def organizationBuilder_addMember(self, body: object) -> object:
        """POST /api/v1/organizations/members · operationId: organizationBuilder_addMember · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/organizations/members", body=body)

    def organizationBuilder_listOrgs(self) -> object:
        """GET /api/v1/organizations/organizations · operationId: organizationBuilder_listOrgs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/organizations/organizations")

    def organizationBuilder_createOrg(self, body: object) -> object:
        """POST /api/v1/organizations/organizations · operationId: organizationBuilder_createOrg · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/organizations/organizations", body=body)

    def organizationBuilder_listMembers(self, orgId: str) -> object:
        """GET /api/v1/organizations/organizations/{orgId}/members · operationId: organizationBuilder_listMembers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/organizations/organizations/{orgId}/members", path_params={"orgId": orgId})

    def organizationBuilder_addUnit(self, body: object) -> object:
        """POST /api/v1/organizations/units · operationId: organizationBuilder_addUnit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/organizations/units", body=body)

    def pageBuilder_listPages(self) -> object:
        """GET /api/v1/pages · operationId: pageBuilder_listPages · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pages")

    def pageBuilder_createPage(self, body: object) -> object:
        """POST /api/v1/pages · operationId: pageBuilder_createPage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pages", body=body)

    def pageBuilder_setBlocks(self, id: str, body: object) -> object:
        """PUT /api/v1/pages/{id}/blocks · operationId: pageBuilder_setBlocks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/pages/{id}/blocks", path_params={"id": id}, body=body)

    def pageBuilder_publishPage(self, id: str, body: object) -> object:
        """PUT /api/v1/pages/{id}/publish · operationId: pageBuilder_publishPage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/pages/{id}/publish", path_params={"id": id}, body=body)

    def pageBuilder_getPage(self, slug: str) -> object:
        """GET /api/v1/pages/{slug} · operationId: pageBuilder_getPage · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pages/{slug}", path_params={"slug": slug})

    def partnerEcosystem_listCertifications(self) -> object:
        """GET /api/v1/partners/certifications · operationId: partnerEcosystem_listCertifications · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/partners/certifications")

    def partnerEcosystem_certifyPartner(self, body: object) -> object:
        """POST /api/v1/partners/certifications · operationId: partnerEcosystem_certifyPartner · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/partners/certifications", body=body)

    def partnerEcosystem_listPartners(self) -> object:
        """GET /api/v1/partners/partners · operationId: partnerEcosystem_listPartners · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/partners/partners")

    def partnerEcosystem_createPartner(self, body: object) -> object:
        """POST /api/v1/partners/partners · operationId: partnerEcosystem_createPartner · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/partners/partners", body=body)

    def paymentIntentEngine_listAttempts(self) -> object:
        """GET /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_listAttempts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/attempts")

    def paymentIntentEngine_recordAttempt(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/attempts", body=body)

    def paymentIntentEngine_listCurrencies(self) -> object:
        """GET /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/currencies")

    def paymentIntentEngine_upsertCurrency(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_upsertCurrency · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/currencies", body=body)

    def paymentIntentEngine_listDisputes(self) -> object:
        """GET /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_listDisputes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/disputes")

    def paymentIntentEngine_createDispute(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_createDispute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/disputes", body=body)

    def paymentIntentEngine_resolveDispute(self, id: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/disputes/{id}/resolve · operationId: paymentIntentEngine_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/disputes/{id}/resolve", path_params={"id": id}, body=body)

    def paymentIntentEngine_listGeoRules(self) -> object:
        """GET /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_listGeoRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/geo-rules")

    def paymentIntentEngine_createGeoRule(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_createGeoRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/geo-rules", body=body)

    def paymentIntentEngine_listHealth(self) -> object:
        """GET /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_listHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/health")

    def paymentIntentEngine_recordHealth(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_recordHealth · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/health", body=body)

    def paymentIntentEngine_listIntents(self) -> object:
        """GET /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_listIntents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/intents")

    def paymentIntentEngine_createIntent(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_createIntent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/intents", body=body)

    def paymentExecution_confirmIntent(self, id: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/intents/{id}/confirm · operationId: paymentExecution_confirmIntent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/intents/{id}/confirm", path_params={"id": id}, body=body)

    def paymentExecution_executeIntent(self, id: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/intents/{id}/execute · operationId: paymentExecution_executeIntent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/intents/{id}/execute", path_params={"id": id}, body=body)

    def paymentIntentEngine_selectProvider(self, id: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/intents/{id}/provider · operationId: paymentIntentEngine_selectProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/intents/{id}/provider", path_params={"id": id}, body=body)

    def paymentIntentEngine_updateStatus(self, id: str, body: object) -> object:
        """PATCH /api/v1/payment-intent-engine/intents/{id}/status · operationId: paymentIntentEngine_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/payment-intent-engine/intents/{id}/status", path_params={"id": id}, body=body)

    def paymentIntentEngine_listProviders(self) -> object:
        """GET /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_listProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/providers")

    def paymentIntentEngine_upsertProvider(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_upsertProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/providers", body=body)

    def paymentExecution_executionModes(self) -> object:
        """GET /api/v1/payment-intent-engine/providers/execution · operationId: paymentExecution_executionModes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/providers/execution")

    def paymentExecution_syncProviders(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/providers/sync · operationId: paymentExecution_syncProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/providers/sync", body=body)

    def paymentIntentEngine_listReconciliations(self) -> object:
        """GET /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_listReconciliations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/reconciliation")

    def paymentIntentEngine_createReconciliation(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_createReconciliation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/reconciliation", body=body)

    def paymentIntentEngine_listReconCases(self) -> object:
        """GET /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_listReconCases · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/reconciliation-cases")

    def paymentIntentEngine_createReconCase(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_createReconCase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/reconciliation-cases", body=body)

    def paymentIntentEngine_resolveReconCase(self, id: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve · operationId: paymentIntentEngine_resolveReconCase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve", path_params={"id": id}, body=body)

    def paymentIntentEngine_listWebhooks(self) -> object:
        """GET /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_listWebhooks · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/webhooks")

    def paymentIntentEngine_ingestWebhook(self, body: object) -> object:
        """POST /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_ingestWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/webhooks", body=body)

    def paymentIntentEngine_markWebhookProcessed(self, id: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/webhooks/{id}/processed · operationId: paymentIntentEngine_markWebhookProcessed · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/webhooks/{id}/processed", path_params={"id": id}, body=body)

    def paymentExecution_engineWebhook_2(self, provider: str) -> object:
        """GET /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payment-intent-engine/webhooks/{provider}", path_params={"provider": provider})

    def paymentExecution_engineWebhook(self, provider: str, body: object) -> object:
        """POST /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payment-intent-engine/webhooks/{provider}", path_params={"provider": provider}, body=body)

    def payment_listConfiguredGateways(self) -> object:
        """GET /api/v1/payments/gateways · operationId: payment_listConfiguredGateways · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/payments/gateways")

    def payment_initializePayment(self, body: object) -> object:
        """POST /api/v1/payments/initialize · operationId: payment_initializePayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/payments/initialize", body=body)

    def payment_myTransactions(self) -> object:
        """GET /api/v1/payments/transactions · operationId: payment_myTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payments/transactions")

    def payment_verifyPayment(self) -> object:
        """GET /api/v1/payments/verify · operationId: payment_verifyPayment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/payments/verify")

    def payment_webhook_2(self, gateway: str) -> object:
        """GET /api/v1/payments/webhook/{gateway} · operationId: payment_webhook_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/payments/webhook/{gateway}", path_params={"gateway": gateway})

    def payment_webhook(self, gateway: str, body: object) -> object:
        """POST /api/v1/payments/webhook/{gateway} · operationId: payment_webhook · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/payments/webhook/{gateway}", path_params={"gateway": gateway}, body=body)

    def pharmacy_getHealthcareOverview(self) -> object:
        """GET /api/v1/pharmacy · operationId: pharmacy_getHealthcareOverview · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy")

    def pharmacy_adminAccessLogs(self) -> object:
        """GET /api/v1/pharmacy/admin/audit/access · operationId: pharmacy_adminAccessLogs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/audit/access")

    def pharmacy_adminReviewDecisions(self) -> object:
        """GET /api/v1/pharmacy/admin/audit/decisions · operationId: pharmacy_adminReviewDecisions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/audit/decisions")

    def pharmacy_adminVerifyAuditChain(self) -> object:
        """GET /api/v1/pharmacy/admin/audit/verify · operationId: pharmacy_adminVerifyAuditChain · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/audit/verify")

    def pharmacy_adminReviewCredential(self, credentialId: str, body: object) -> object:
        """POST /api/v1/pharmacy/admin/credentials/{credentialId}/review · operationId: pharmacy_adminReviewCredential · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/credentials/{credentialId}/review", path_params={"credentialId": credentialId}, body=body)

    def pharmacy_adminExpiringCredentials(self) -> object:
        """GET /api/v1/pharmacy/admin/expiring-credentials · operationId: pharmacy_adminExpiringCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/expiring-credentials")

    def pharmacy_adminListIncidents(self) -> object:
        """GET /api/v1/pharmacy/admin/incidents · operationId: pharmacy_adminListIncidents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/incidents")

    def pharmacy_adminGetIncident(self, ref: str) -> object:
        """GET /api/v1/pharmacy/admin/incidents/{ref} · operationId: pharmacy_adminGetIncident · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/incidents/{ref}", path_params={"ref": ref})

    def pharmacy_adminActOnIncident(self, ref: str, body: object) -> object:
        """POST /api/v1/pharmacy/admin/incidents/{ref}/action · operationId: pharmacy_adminActOnIncident · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/incidents/{ref}/action", path_params={"ref": ref}, body=body)

    def pharmacy_adminIncidentStats(self) -> object:
        """GET /api/v1/pharmacy/admin/incidents/stats · operationId: pharmacy_adminIncidentStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/incidents/stats")

    def pharmacy_adminListMedicines(self) -> object:
        """GET /api/v1/pharmacy/admin/medicines · operationId: pharmacy_adminListMedicines · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/medicines")

    def pharmacy_adminReviewMedicine(self, medicineId: str, body: object) -> object:
        """POST /api/v1/pharmacy/admin/medicines/{medicineId}/review · operationId: pharmacy_adminReviewMedicine · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/medicines/{medicineId}/review", path_params={"medicineId": medicineId}, body=body)

    def pharmacy_adminListProviders(self) -> object:
        """GET /api/v1/pharmacy/admin/providers · operationId: pharmacy_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/providers")

    def pharmacy_adminReviewProvider(self, providerId: str, body: object) -> object:
        """POST /api/v1/pharmacy/admin/providers/{providerId}/review · operationId: pharmacy_adminReviewProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/providers/{providerId}/review", path_params={"providerId": providerId}, body=body)

    def pharmacy_adminListRegions(self) -> object:
        """GET /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminListRegions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/regions")

    def pharmacy_adminUpsertRegion(self, body: object) -> object:
        """PUT /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/pharmacy/admin/regions", body=body)

    def pharmacy_adminSuspendRegion(self, countryCode: str, body: object) -> object:
        """POST /api/v1/pharmacy/admin/regions/{countryCode}/suspend · operationId: pharmacy_adminSuspendRegion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/regions/{countryCode}/suspend", path_params={"countryCode": countryCode}, body=body)

    def pharmacy_adminListServices(self) -> object:
        """GET /api/v1/pharmacy/admin/services · operationId: pharmacy_adminListServices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/services")

    def pharmacy_adminReviewService(self, serviceUid: str, body: object) -> object:
        """POST /api/v1/pharmacy/admin/services/{serviceUid}/review · operationId: pharmacy_adminReviewService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/services/{serviceUid}/review", path_params={"serviceUid": serviceUid}, body=body)

    def pharmacy_adminHealthcareStats(self) -> object:
        """GET /api/v1/pharmacy/admin/stats · operationId: pharmacy_adminHealthcareStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/admin/stats")

    def pharmacy_adminRunHealthcareSweep(self, body: object) -> object:
        """POST /api/v1/pharmacy/admin/sweep · operationId: pharmacy_adminRunHealthcareSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/admin/sweep", body=body)

    def pharmacy_healthAssistantCapabilities(self) -> object:
        """GET /api/v1/pharmacy/assistant · operationId: pharmacy_healthAssistantCapabilities · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/assistant")

    def pharmacy_askHealthAssistant(self, body: object) -> object:
        """POST /api/v1/pharmacy/assistant · operationId: pharmacy_askHealthAssistant · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/assistant", body=body)

    def pharmacy_getHealthcareAvailability(self) -> object:
        """GET /api/v1/pharmacy/availability · operationId: pharmacy_getHealthcareAvailability · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/availability")

    def pharmacy_getBenefits(self) -> object:
        """GET /api/v1/pharmacy/benefits · operationId: pharmacy_getBenefits · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/benefits")

    def pharmacy_checkBenefits(self, body: object) -> object:
        """POST /api/v1/pharmacy/benefits/check · operationId: pharmacy_checkBenefits · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/benefits/check", body=body)

    def pharmacy_getMyHealthcareConsents(self) -> object:
        """GET /api/v1/pharmacy/consents · operationId: pharmacy_getMyHealthcareConsents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/consents")

    def pharmacy_setMyHealthcareConsent(self, body: object) -> object:
        """POST /api/v1/pharmacy/consents · operationId: pharmacy_setMyHealthcareConsent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/consents", body=body)

    def pharmacy_uploadHealthcareDocument(self, body: object) -> object:
        """POST /api/v1/pharmacy/documents · operationId: pharmacy_uploadHealthcareDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/documents", body=body)

    def pharmacy_listEducation(self) -> object:
        """GET /api/v1/pharmacy/education · operationId: pharmacy_listEducation · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/education")

    def pharmacy_getEducationArticle(self, slug: str) -> object:
        """GET /api/v1/pharmacy/education/{slug} · operationId: pharmacy_getEducationArticle · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/education/{slug}", path_params={"slug": slug})

    def pharmacy_reportIncident(self, body: object) -> object:
        """POST /api/v1/pharmacy/incidents · operationId: pharmacy_reportIncident · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/pharmacy/incidents", body=body)

    def pharmacy_listMyIncidents(self) -> object:
        """GET /api/v1/pharmacy/incidents/mine · operationId: pharmacy_listMyIncidents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/incidents/mine")

    def pharmacy_listHealthcareMedicines(self) -> object:
        """GET /api/v1/pharmacy/medicines · operationId: pharmacy_listHealthcareMedicines · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/medicines")

    def pharmacy_getHealthcareMedicine(self, productId: str) -> object:
        """GET /api/v1/pharmacy/medicines/{productId} · operationId: pharmacy_getHealthcareMedicine · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/medicines/{productId}", path_params={"productId": productId})

    def pharmacy_listMyPharmacyOrders(self) -> object:
        """GET /api/v1/pharmacy/orders · operationId: pharmacy_listMyPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/orders")

    def pharmacy_cancelPharmacyOrder(self, orderId: str, body: object) -> object:
        """POST /api/v1/pharmacy/orders/{orderId}/cancel · operationId: pharmacy_cancelPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/orders/{orderId}/cancel", path_params={"orderId": orderId}, body=body)

    def pharmacy_getPharmacyOrderManifest(self, orderId: str) -> object:
        """GET /api/v1/pharmacy/orders/{orderId}/manifest · operationId: pharmacy_getPharmacyOrderManifest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/orders/{orderId}/manifest", path_params={"orderId": orderId})

    def pharmacy_reviewPharmacyOrder(self, orderId: str, body: object) -> object:
        """POST /api/v1/pharmacy/orders/{orderId}/review · operationId: pharmacy_reviewPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/orders/{orderId}/review", path_params={"orderId": orderId}, body=body)

    def pharmacy_listProviderPharmacyOrders(self) -> object:
        """GET /api/v1/pharmacy/orders/queue · operationId: pharmacy_listProviderPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/orders/queue")

    def pharmacy_getMyPrescriptionFlags(self) -> object:
        """GET /api/v1/pharmacy/pharmacy-product-flags · operationId: pharmacy_getMyPrescriptionFlags · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/pharmacy-product-flags")

    def pharmacy_getPrescriptionRequirements(self) -> object:
        """GET /api/v1/pharmacy/prescription-requirements · operationId: pharmacy_getPrescriptionRequirements · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/prescription-requirements")

    def pharmacy_listMyPrescriptions(self) -> object:
        """GET /api/v1/pharmacy/prescriptions · operationId: pharmacy_listMyPrescriptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/prescriptions")

    def pharmacy_submitPrescription(self, body: object) -> object:
        """POST /api/v1/pharmacy/prescriptions · operationId: pharmacy_submitPrescription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/prescriptions", body=body)

    def pharmacy_getMyPrescription(self, ref: str) -> object:
        """GET /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_getMyPrescription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/prescriptions/{ref}", path_params={"ref": ref})

    def pharmacy_deleteMyPrescription(self, ref: str) -> object:
        """DELETE /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_deleteMyPrescription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/pharmacy/prescriptions/{ref}", path_params={"ref": ref})

    def pharmacy_getMyPrescriptionAccess(self, ref: str) -> object:
        """GET /api/v1/pharmacy/prescriptions/{ref}/access-log · operationId: pharmacy_getMyPrescriptionAccess · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/prescriptions/{ref}/access-log", path_params={"ref": ref})

    def pharmacy_cancelMyPrescription(self, ref: str, body: object) -> object:
        """POST /api/v1/pharmacy/prescriptions/{ref}/cancel · operationId: pharmacy_cancelMyPrescription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/prescriptions/{ref}/cancel", path_params={"ref": ref}, body=body)

    def pharmacy_reviewPrescription(self, ref: str, body: object) -> object:
        """POST /api/v1/pharmacy/prescriptions/{ref}/review · operationId: pharmacy_reviewPrescription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/prescriptions/{ref}/review", path_params={"ref": ref}, body=body)

    def pharmacy_listPharmacyPrescriptionQueue(self) -> object:
        """GET /api/v1/pharmacy/prescriptions/queue · operationId: pharmacy_listPharmacyPrescriptionQueue · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/prescriptions/queue")

    def pharmacy_applyAsHealthcareProvider(self, body: object) -> object:
        """POST /api/v1/pharmacy/provider/apply · operationId: pharmacy_applyAsHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/apply", body=body)

    def pharmacy_addHealthcareCredential(self, body: object) -> object:
        """POST /api/v1/pharmacy/provider/credentials · operationId: pharmacy_addHealthcareCredential · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/credentials", body=body)

    def pharmacy_getMyHealthcareProvider(self) -> object:
        """GET /api/v1/pharmacy/provider/me · operationId: pharmacy_getMyHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/provider/me")

    def pharmacy_listMyMedicines(self) -> object:
        """GET /api/v1/pharmacy/provider/medicines · operationId: pharmacy_listMyMedicines · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/provider/medicines")

    def pharmacy_upsertMyMedicine(self, body: object) -> object:
        """POST /api/v1/pharmacy/provider/medicines · operationId: pharmacy_upsertMyMedicine · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/medicines", body=body)

    def pharmacy_listMedicineBatches(self, productId: str) -> object:
        """GET /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_listMedicineBatches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/provider/medicines/{productId}/batches", path_params={"productId": productId})

    def pharmacy_addMedicineBatch(self, productId: str, body: object) -> object:
        """POST /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_addMedicineBatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/medicines/{productId}/batches", path_params={"productId": productId}, body=body)

    def pharmacy_submitMyMedicine(self, productId: str, body: object) -> object:
        """POST /api/v1/pharmacy/provider/medicines/{productId}/submit · operationId: pharmacy_submitMyMedicine · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/medicines/{productId}/submit", path_params={"productId": productId}, body=body)

    def pharmacy_listMyHealthcareServices(self) -> object:
        """GET /api/v1/pharmacy/provider/services · operationId: pharmacy_listMyHealthcareServices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/provider/services")

    def pharmacy_upsertMyHealthcareService(self, body: object) -> object:
        """POST /api/v1/pharmacy/provider/services · operationId: pharmacy_upsertMyHealthcareService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/services", body=body)

    def pharmacy_listHealthcareStaff(self) -> object:
        """GET /api/v1/pharmacy/provider/staff · operationId: pharmacy_listHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pharmacy/provider/staff")

    def pharmacy_addHealthcareStaff(self, body: object) -> object:
        """POST /api/v1/pharmacy/provider/staff · operationId: pharmacy_addHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/staff", body=body)

    def pharmacy_submitHealthcareVerification(self, body: object) -> object:
        """POST /api/v1/pharmacy/provider/submit-verification · operationId: pharmacy_submitHealthcareVerification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/provider/submit-verification", body=body)

    def pharmacy_listHealthcareProviders(self) -> object:
        """GET /api/v1/pharmacy/providers · operationId: pharmacy_listHealthcareProviders · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/providers")

    def pharmacy_getHealthcareProvider(self, slug: str) -> object:
        """GET /api/v1/pharmacy/providers/{slug} · operationId: pharmacy_getHealthcareProvider · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/providers/{slug}", path_params={"slug": slug})

    def pharmacy_listHealthcareServices(self) -> object:
        """GET /api/v1/pharmacy/services · operationId: pharmacy_listHealthcareServices · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/services")

    def pharmacy_bookHealthcareService(self, serviceUid: str, body: object) -> object:
        """POST /api/v1/pharmacy/services/{serviceUid}/book · operationId: pharmacy_bookHealthcareService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pharmacy/services/{serviceUid}/book", path_params={"serviceUid": serviceUid}, body=body)

    def pharmacy_listWellnessProgrammes(self) -> object:
        """GET /api/v1/pharmacy/wellness · operationId: pharmacy_listWellnessProgrammes · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/pharmacy/wellness")

    def policyManagement_addApproval(self, body: object) -> object:
        """POST /api/v1/policies/approvals · operationId: policyManagement_addApproval · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/policies/approvals", body=body)

    def policyManagement_upsertDashboard(self, body: object) -> object:
        """POST /api/v1/policies/compliance-dashboard · operationId: policyManagement_upsertDashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/policies/compliance-dashboard", body=body)

    def policyManagement_listEnforcements(self) -> object:
        """GET /api/v1/policies/enforcements · operationId: policyManagement_listEnforcements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/policies/enforcements")

    def policyManagement_recordEnforcement(self, body: object) -> object:
        """POST /api/v1/policies/enforcements · operationId: policyManagement_recordEnforcement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/policies/enforcements", body=body)

    def policyManagement_attachEvidence(self, body: object) -> object:
        """POST /api/v1/policies/evidence · operationId: policyManagement_attachEvidence · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/policies/evidence", body=body)

    def policyManagement_listApprovals(self, policyId: str) -> object:
        """GET /api/v1/policies/policies/{policyId}/approvals · operationId: policyManagement_listApprovals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/policies/policies/{policyId}/approvals", path_params={"policyId": policyId})

    def policyManagement_listEvidence(self, policyId: str) -> object:
        """GET /api/v1/policies/policies/{policyId}/evidence · operationId: policyManagement_listEvidence · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/policies/policies/{policyId}/evidence", path_params={"policyId": policyId})

    def policyManagement_listVersions(self, policyId: str, query: Any = None) -> object:
        """GET /api/v1/policies/policies/{policyId}/versions · operationId: policyManagement_listVersions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/policies/policies/{policyId}/versions", path_params={"policyId": policyId}, query=query)

    def policyManagement_createVersion(self, body: object) -> object:
        """POST /api/v1/policies/versions · operationId: policyManagement_createVersion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/policies/versions", body=body)

    def pos_branchAvailability(self) -> object:
        """GET /api/v1/pos/availability · operationId: pos_branchAvailability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/availability")

    def pos_cashMovement(self, body: object) -> object:
        """POST /api/v1/pos/cash-movements · operationId: pos_cashMovement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/cash-movements", body=body)

    def pos_checkout(self, body: object) -> object:
        """POST /api/v1/pos/checkout · operationId: pos_checkout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/checkout", body=body)

    def pos_hardwareList(self) -> object:
        """GET /api/v1/pos/hardware · operationId: pos_hardwareList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/hardware")

    def pos_hardwareGuidance(self, kind: str) -> object:
        """GET /api/v1/pos/hardware/{kind}/guidance · operationId: pos_hardwareGuidance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/hardware/{kind}/guidance", path_params={"kind": kind})

    def pos_get_hardware_kinds(self) -> object:
        """GET /api/v1/pos/hardware/kinds · operationId: pos_get_hardware_kinds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/hardware/kinds")

    def pos_hardwareTest(self, body: object) -> object:
        """POST /api/v1/pos/hardware/test · operationId: pos_hardwareTest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/hardware/test", body=body)

    def pos_post_heartbeat(self, body: object) -> object:
        """POST /api/v1/pos/heartbeat · operationId: pos_post_heartbeat · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/heartbeat", body=body)

    def pos_lookup(self) -> object:
        """GET /api/v1/pos/lookup · operationId: pos_lookup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/lookup")

    def pos_myCashier(self) -> object:
        """GET /api/v1/pos/me · operationId: pos_myCashier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/me")

    def pos_ping(self) -> object:
        """GET /api/v1/pos/ping · operationId: pos_ping · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/ping")

    def pos_get_receipts(self) -> object:
        """GET /api/v1/pos/receipts · operationId: pos_get_receipts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/receipts")

    def pos_post_returns(self, body: object) -> object:
        """POST /api/v1/pos/returns · operationId: pos_post_returns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/returns", body=body)

    def pos_post_returns_id_approve(self, id: str, body: object) -> object:
        """POST /api/v1/pos/returns/{id}/approve · operationId: pos_post_returns_id_approve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/returns/{id}/approve", path_params={"id": id}, body=body)

    def pos_post_returns_id_inspect(self, id: str, body: object) -> object:
        """POST /api/v1/pos/returns/{id}/inspect · operationId: pos_post_returns_id_inspect · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/returns/{id}/inspect", path_params={"id": id}, body=body)

    def pos_post_returns_id_refund(self, id: str, body: object) -> object:
        """POST /api/v1/pos/returns/{id}/refund · operationId: pos_post_returns_id_refund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/returns/{id}/refund", path_params={"id": id}, body=body)

    def pos_myShifts(self) -> object:
        """GET /api/v1/pos/shifts · operationId: pos_myShifts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/shifts")

    def pos_closeShift(self, body: object) -> object:
        """POST /api/v1/pos/shifts/close · operationId: pos_closeShift · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/shifts/close", body=body)

    def pos_openShift(self, body: object) -> object:
        """POST /api/v1/pos/shifts/open · operationId: pos_openShift · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/shifts/open", body=body)

    def pos_syncOffline(self, body: object) -> object:
        """POST /api/v1/pos/sync · operationId: pos_syncOffline · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/sync", body=body)

    def pos_myTransactions(self) -> object:
        """GET /api/v1/pos/transactions · operationId: pos_myTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/pos/transactions")

    def pos_cancelTransaction(self, id: str, body: object) -> object:
        """POST /api/v1/pos/transactions/{id}/cancel · operationId: pos_cancelTransaction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/pos/transactions/{id}/cancel", path_params={"id": id}, body=body)

    def privateSecurity_adminAnalytics(self) -> object:
        """GET /api/v1/private-security/admin/analytics · operationId: privateSecurity_adminAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/analytics")

    def privateSecurity_adminAssignments(self) -> object:
        """GET /api/v1/private-security/admin/assignments · operationId: privateSecurity_adminAssignments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/assignments")

    def privateSecurity_adminReviewDocument(self, documentId: str, body: object) -> object:
        """POST /api/v1/private-security/admin/documents/{documentId}/review · operationId: privateSecurity_adminReviewDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/admin/documents/{documentId}/review", path_params={"documentId": documentId}, body=body)

    def privateSecurity_adminExpireSweep(self, body: object) -> object:
        """POST /api/v1/private-security/admin/expire-sweep · operationId: privateSecurity_adminExpireSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/admin/expire-sweep", body=body)

    def privateSecurity_adminPolicies(self) -> object:
        """GET /api/v1/private-security/admin/policies · operationId: privateSecurity_adminPolicies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/policies")

    def privateSecurity_adminUpsertPolicy(self, body: object) -> object:
        """PUT /api/v1/private-security/admin/policies · operationId: privateSecurity_adminUpsertPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/private-security/admin/policies", body=body)

    def privateSecurity_adminReports(self) -> object:
        """GET /api/v1/private-security/admin/reports · operationId: privateSecurity_adminReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/reports")

    def privateSecurity_adminResolveReport(self, reportId: str, body: object) -> object:
        """POST /api/v1/private-security/admin/reports/{reportId}/resolve · operationId: privateSecurity_adminResolveReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/admin/reports/{reportId}/resolve", path_params={"reportId": reportId}, body=body)

    def privateSecurity_adminRequests(self) -> object:
        """GET /api/v1/private-security/admin/requests · operationId: privateSecurity_adminRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/requests")

    def privateSecurity_adminVerifications(self) -> object:
        """GET /api/v1/private-security/admin/verifications · operationId: privateSecurity_adminVerifications · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/verifications")

    def privateSecurity_adminVerification(self, vendorId: str) -> object:
        """GET /api/v1/private-security/admin/verifications/{vendorId} · operationId: privateSecurity_adminVerification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/admin/verifications/{vendorId}", path_params={"vendorId": vendorId})

    def privateSecurity_adminReviewVerification(self, vendorId: str, body: object) -> object:
        """POST /api/v1/private-security/admin/verifications/{vendorId}/review · operationId: privateSecurity_adminReviewVerification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/admin/verifications/{vendorId}/review", path_params={"vendorId": vendorId}, body=body)

    def privateSecurity_cancelAssignment(self, assignmentId: str, body: object) -> object:
        """POST /api/v1/private-security/assignments/{assignmentId}/cancel · operationId: privateSecurity_cancelAssignment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/cancel", path_params={"assignmentId": assignmentId}, body=body)

    def privateSecurity_claimCompletion(self, assignmentId: str, body: object) -> object:
        """POST /api/v1/private-security/assignments/{assignmentId}/claim-completion · operationId: privateSecurity_claimCompletion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/claim-completion", path_params={"assignmentId": assignmentId}, body=body)

    def privateSecurity_confirmCompletion(self, assignmentId: str, body: object) -> object:
        """POST /api/v1/private-security/assignments/{assignmentId}/confirm-completion · operationId: privateSecurity_confirmCompletion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/confirm-completion", path_params={"assignmentId": assignmentId}, body=body)

    def privateSecurity_disputeAssignment(self, assignmentId: str, body: object) -> object:
        """POST /api/v1/private-security/assignments/{assignmentId}/dispute · operationId: privateSecurity_disputeAssignment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/dispute", path_params={"assignmentId": assignmentId}, body=body)

    def privateSecurity_rejectClaim(self, assignmentId: str, body: object) -> object:
        """POST /api/v1/private-security/assignments/{assignmentId}/reject-claim · operationId: privateSecurity_rejectClaim · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/reject-claim", path_params={"assignmentId": assignmentId}, body=body)

    def privateSecurity_startAssignment(self, assignmentId: str, body: object) -> object:
        """POST /api/v1/private-security/assignments/{assignmentId}/start · operationId: privateSecurity_startAssignment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/start", path_params={"assignmentId": assignmentId}, body=body)

    def privateSecurity_myAssignments(self) -> object:
        """GET /api/v1/private-security/assignments/mine · operationId: privateSecurity_myAssignments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/assignments/mine")

    def privateSecurity_catalog(self) -> object:
        """GET /api/v1/private-security/catalog · operationId: privateSecurity_catalog · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/catalog")

    def privateSecurity_listings(self) -> object:
        """GET /api/v1/private-security/listings · operationId: privateSecurity_listings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/listings")

    def privateSecurity_upsertListingDetail(self, productId: str, body: object) -> object:
        """PUT /api/v1/private-security/listings/{productId}/detail · operationId: privateSecurity_upsertListingDetail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/private-security/listings/{productId}/detail", path_params={"productId": productId}, body=body)

    def privateSecurity_providers(self) -> object:
        """GET /api/v1/private-security/providers · operationId: privateSecurity_providers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/providers")

    def privateSecurity_provider(self, vendorId: str) -> object:
        """GET /api/v1/private-security/providers/{vendorId} · operationId: privateSecurity_provider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/providers/{vendorId}", path_params={"vendorId": vendorId})

    def privateSecurity_acceptQuote(self, quoteId: str, body: object) -> object:
        """POST /api/v1/private-security/quotes/{quoteId}/accept · operationId: privateSecurity_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/quotes/{quoteId}/accept", path_params={"quoteId": quoteId}, body=body)

    def privateSecurity_rejectQuote(self, quoteId: str, body: object) -> object:
        """POST /api/v1/private-security/quotes/{quoteId}/reject · operationId: privateSecurity_rejectQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/quotes/{quoteId}/reject", path_params={"quoteId": quoteId}, body=body)

    def privateSecurity_withdrawQuote(self, quoteId: str, body: object) -> object:
        """POST /api/v1/private-security/quotes/{quoteId}/withdraw · operationId: privateSecurity_withdrawQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/quotes/{quoteId}/withdraw", path_params={"quoteId": quoteId}, body=body)

    def privateSecurity_reportProvider(self, body: object) -> object:
        """POST /api/v1/private-security/reports · operationId: privateSecurity_reportProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/reports", body=body)

    def privateSecurity_createRequest(self, body: object) -> object:
        """POST /api/v1/private-security/requests · operationId: privateSecurity_createRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/requests", body=body)

    def privateSecurity_getRequest(self, requestId: str) -> object:
        """GET /api/v1/private-security/requests/{requestId} · operationId: privateSecurity_getRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/requests/{requestId}", path_params={"requestId": requestId})

    def privateSecurity_cancelRequest(self, requestId: str, body: object) -> object:
        """POST /api/v1/private-security/requests/{requestId}/cancel · operationId: privateSecurity_cancelRequest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/requests/{requestId}/cancel", path_params={"requestId": requestId}, body=body)

    def privateSecurity_submitQuote(self, requestId: str, body: object) -> object:
        """POST /api/v1/private-security/requests/{requestId}/quotes · operationId: privateSecurity_submitQuote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/requests/{requestId}/quotes", path_params={"requestId": requestId}, body=body)

    def privateSecurity_myRequests(self) -> object:
        """GET /api/v1/private-security/requests/mine · operationId: privateSecurity_myRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/requests/mine")

    def privateSecurity_openRequests(self) -> object:
        """GET /api/v1/private-security/vendor/open-requests · operationId: privateSecurity_openRequests · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/vendor/open-requests")

    def privateSecurity_myQuotes(self) -> object:
        """GET /api/v1/private-security/vendor/quotes · operationId: privateSecurity_myQuotes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/vendor/quotes")

    def privateSecurity_apply(self, body: object) -> object:
        """POST /api/v1/private-security/verification/apply · operationId: privateSecurity_apply · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/verification/apply", body=body)

    def privateSecurity_addDocument(self, body: object) -> object:
        """POST /api/v1/private-security/verification/documents · operationId: privateSecurity_addDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/private-security/verification/documents", body=body)

    def privateSecurity_removeDocument(self, documentId: str) -> object:
        """DELETE /api/v1/private-security/verification/documents/{documentId} · operationId: privateSecurity_removeDocument · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/private-security/verification/documents/{documentId}", path_params={"documentId": documentId})

    def privateSecurity_myVerification(self) -> object:
        """GET /api/v1/private-security/verification/me · operationId: privateSecurity_myVerification · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/private-security/verification/me")

    def procurement_approvePurchase(self, body: object) -> object:
        """POST /api/v1/procurement/approvals · operationId: procurement_approvePurchase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/approvals", body=body)

    def procurement_evaluateBid(self, body: object) -> object:
        """POST /api/v1/procurement/bid-evaluations · operationId: procurement_evaluateBid · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/bid-evaluations", body=body)

    def procurement_listBids(self) -> object:
        """GET /api/v1/procurement/bids · operationId: procurement_listBids · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/procurement/bids")

    def procurement_submitBid(self, body: object) -> object:
        """POST /api/v1/procurement/bids · operationId: procurement_submitBid · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/bids", body=body)

    def procurement_listContracts(self) -> object:
        """GET /api/v1/procurement/contracts · operationId: procurement_listContracts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/procurement/contracts")

    def procurement_createContract(self, body: object) -> object:
        """POST /api/v1/procurement/contracts · operationId: procurement_createContract · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/contracts", body=body)

    def procurement_dashboard(self, body: object) -> object:
        """POST /api/v1/procurement/dashboard · operationId: procurement_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/dashboard", body=body)

    def procurement_recordSupplierPerformance(self, body: object) -> object:
        """POST /api/v1/procurement/supplier-performance · operationId: procurement_recordSupplierPerformance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/supplier-performance", body=body)

    def procurement_listSuppliers(self) -> object:
        """GET /api/v1/procurement/suppliers · operationId: procurement_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/procurement/suppliers")

    def procurement_registerSupplier(self, body: object) -> object:
        """POST /api/v1/procurement/suppliers · operationId: procurement_registerSupplier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/suppliers", body=body)

    def procurement_listTenders(self) -> object:
        """GET /api/v1/procurement/tenders · operationId: procurement_listTenders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/procurement/tenders")

    def procurement_createTender(self, body: object) -> object:
        """POST /api/v1/procurement/tenders · operationId: procurement_createTender · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/procurement/tenders", body=body)

    def productTypeEngine_listTypes(self) -> object:
        """GET /api/v1/product-types · operationId: productTypeEngine_listTypes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/product-types")

    def productTypeEngine_typeSchema(self, type: str) -> object:
        """GET /api/v1/product-types/{type} · operationId: productTypeEngine_typeSchema · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/product-types/{type}", path_params={"type": type})

    def productTypeEngine_setAvailability(self, type: str, body: object) -> object:
        """PATCH /api/v1/product-types/{type}/availability · operationId: productTypeEngine_setAvailability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/product-types/{type}/availability", path_params={"type": type}, body=body)

    def productTypeEngine_createTypedProduct(self, type: str, body: object) -> object:
        """POST /api/v1/product-types/{type}/products · operationId: productTypeEngine_createTypedProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/product-types/{type}/products", path_params={"type": type}, body=body)

    def productTypeEngine_validateType(self, type: str, body: object) -> object:
        """POST /api/v1/product-types/{type}/validate · operationId: productTypeEngine_validateType · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/product-types/{type}/validate", path_params={"type": type}, body=body)

    def productTypeEngine_getTypedProduct(self, productId: str) -> object:
        """GET /api/v1/product-types/products/{productId} · operationId: productTypeEngine_getTypedProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/product-types/products/{productId}", path_params={"productId": productId})

    def product_listProducts(self) -> object:
        """GET /api/v1/products · operationId: product_listProducts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products")

    def product_createProduct(self, body: object) -> object:
        """POST /api/v1/products · operationId: product_createProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products", body=body)

    def product_getProduct(self, id: str) -> object:
        """GET /api/v1/products/{id} · operationId: product_getProduct · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/{id}", path_params={"id": id})

    def product_updateProduct(self, id: str, body: object) -> object:
        """PUT /api/v1/products/{id} · operationId: product_updateProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/products/{id}", path_params={"id": id}, body=body)

    def product_deleteProduct(self, id: str) -> object:
        """DELETE /api/v1/products/{id} · operationId: product_deleteProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/products/{id}", path_params={"id": id})

    def productDiscovery_frequentlyPurchasedHandler(self, id: str) -> object:
        """GET /api/v1/products/{id}/frequently-bought-with · operationId: productDiscovery_frequentlyPurchasedHandler · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/{id}/frequently-bought-with", path_params={"id": id})

    def product_getProductOffers(self, id: str) -> object:
        """GET /api/v1/products/{id}/offers · operationId: product_getProductOffers · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/{id}/offers", path_params={"id": id})

    def product_listProductQuestions(self, id: str) -> object:
        """GET /api/v1/products/{id}/questions · operationId: product_listProductQuestions · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/{id}/questions", path_params={"id": id})

    def product_askProductQuestion(self, id: str, body: object) -> object:
        """POST /api/v1/products/{id}/questions · operationId: product_askProductQuestion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products/{id}/questions", path_params={"id": id}, body=body)

    def product_answerProductQuestion(self, id: str, questionId: str, body: object) -> object:
        """POST /api/v1/products/{id}/questions/{questionId}/answers · operationId: product_answerProductQuestion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products/{id}/questions/{questionId}/answers", path_params={"id": id, "questionId": questionId}, body=body)

    def product_setReaction(self, id: str, body: object) -> object:
        """PUT /api/v1/products/{id}/reaction · operationId: product_setReaction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/products/{id}/reaction", path_params={"id": id}, body=body)

    def product_getReactions(self, id: str) -> object:
        """GET /api/v1/products/{id}/reactions · operationId: product_getReactions · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/{id}/reactions", path_params={"id": id})

    def productDiscovery_similarHandler(self, id: str) -> object:
        """GET /api/v1/products/{id}/similar · operationId: productDiscovery_similarHandler · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/{id}/similar", path_params={"id": id})

    def product_bulkUploadCsv(self, body: object) -> object:
        """POST /api/v1/products/bulk-csv · operationId: product_bulkUploadCsv · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products/bulk-csv", body=body)

    def product_listCategories(self) -> object:
        """GET /api/v1/products/categories · operationId: product_listCategories · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/categories")

    def product_createCategory(self, body: object) -> object:
        """POST /api/v1/products/categories · operationId: product_createCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products/categories", body=body)

    def product_updateCategory(self, id: str, body: object) -> object:
        """PATCH /api/v1/products/categories/{id} · operationId: product_updateCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/products/categories/{id}", path_params={"id": id}, body=body)

    def product_listManagedCategories(self) -> object:
        """GET /api/v1/products/categories/manage · operationId: product_listManagedCategories · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/products/categories/manage")

    def product_compareProducts(self) -> object:
        """GET /api/v1/products/compare · operationId: product_compareProducts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/compare")

    def product_getSavedComparison(self) -> object:
        """GET /api/v1/products/compare/saved · operationId: product_getSavedComparison · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/products/compare/saved")

    def product_addSavedComparison(self, body: object) -> object:
        """POST /api/v1/products/compare/saved · operationId: product_addSavedComparison · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products/compare/saved", body=body)

    def product_removeSavedComparison(self, productId: str) -> object:
        """DELETE /api/v1/products/compare/saved/{productId} · operationId: product_removeSavedComparison · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/products/compare/saved/{productId}", path_params={"productId": productId})

    def product_uploadProductMedia(self, body: object) -> object:
        """POST /api/v1/products/media-upload · operationId: product_uploadProductMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/products/media-upload", body=body)

    def product_listReactions(self) -> object:
        """GET /api/v1/products/reactions · operationId: product_listReactions · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/products/reactions")

    def professionalService_bookings(self) -> object:
        """GET /api/v1/professional-services/bookings · operationId: professionalService_bookings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/professional-services/bookings")

    def professionalService_createListing(self, body: object) -> object:
        """POST /api/v1/professional-services/listings · operationId: professionalService_createListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/professional-services/listings", body=body)

    def professionalService_getListing(self, id: str) -> object:
        """GET /api/v1/professional-services/listings/{id} · operationId: professionalService_getListing · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/professional-services/listings/{id}", path_params={"id": id})

    def professionalService_updateListing(self, id: str, body: object) -> object:
        """PATCH /api/v1/professional-services/listings/{id} · operationId: professionalService_updateListing · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/professional-services/listings/{id}", path_params={"id": id}, body=body)

    def professionalService_availability(self, id: str) -> object:
        """GET /api/v1/professional-services/listings/{id}/availability · operationId: professionalService_availability · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/professional-services/listings/{id}/availability", path_params={"id": id})

    def professionalService_book(self, id: str, body: object) -> object:
        """POST /api/v1/professional-services/listings/{id}/book · operationId: professionalService_book · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/professional-services/listings/{id}/book", path_params={"id": id}, body=body)

    def professionalService_myListings(self) -> object:
        """GET /api/v1/professional-services/my-listings · operationId: professionalService_myListings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/professional-services/my-listings")

    def professionalService_getMyProfile(self) -> object:
        """GET /api/v1/professional-services/profile · operationId: professionalService_getMyProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/professional-services/profile")

    def professionalService_upsertProfile(self, body: object) -> object:
        """PUT /api/v1/professional-services/profile · operationId: professionalService_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/professional-services/profile", body=body)

    def professionalService_getProfile(self, userId: str) -> object:
        """GET /api/v1/professional-services/profiles/{userId} · operationId: professionalService_getProfile · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/professional-services/profiles/{userId}", path_params={"userId": userId})

    def professionalService_reindex(self, body: object) -> object:
        """POST /api/v1/professional-services/reindex · operationId: professionalService_reindex · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/professional-services/reindex", body=body)

    def promotion_listPromotions(self) -> object:
        """GET /api/v1/promotions · operationId: promotion_listPromotions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/promotions")

    def promotion_createPromotion(self, body: object) -> object:
        """POST /api/v1/promotions · operationId: promotion_createPromotion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/promotions", body=body)

    def promotion_validateAndApply_2(self, id: str, body: object) -> object:
        """POST /api/v1/promotions/{id}/apply · operationId: promotion_validateAndApply_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/promotions/{id}/apply", path_params={"id": id}, body=body)

    def promotion_validateAndApply(self, id: str) -> object:
        """GET /api/v1/promotions/{id}/validate · operationId: promotion_validateAndApply · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/promotions/{id}/validate", path_params={"id": id})

    def promotion_listMyPromotions(self) -> object:
        """GET /api/v1/promotions/mine · operationId: promotion_listMyPromotions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/promotions/mine")

    def invoice_viewInvoiceByToken(self, token: str) -> object:
        """GET /api/v1/public/invoices/{token} · operationId: invoice_viewInvoiceByToken · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/public/invoices/{token}", path_params={"token": token})

    def invoice_downloadInvoicePdfByToken(self, token: str) -> object:
        """GET /api/v1/public/invoices/{token}/pdf · operationId: invoice_downloadInvoicePdfByToken · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/public/invoices/{token}/pdf", path_params={"token": token})

    def realtime_listEvents(self) -> object:
        """GET /api/v1/realtime/events · operationId: realtime_listEvents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/realtime/events")

    def aiRecommendation_assistant(self, body: object) -> object:
        """POST /api/v1/recommendations/assistant · operationId: aiRecommendation_assistant · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/recommendations/assistant", body=body)

    def aiRecommendation_forYou(self, userId: str) -> object:
        """GET /api/v1/recommendations/for-you/{userId} · operationId: aiRecommendation_forYou · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/recommendations/for-you/{userId}", path_params={"userId": userId})

    def aiRecommendation_frequentlyBought(self, productId: str) -> object:
        """GET /api/v1/recommendations/frequently-bought/{productId} · operationId: aiRecommendation_frequentlyBought · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/recommendations/frequently-bought/{productId}", path_params={"productId": productId})

    def aiRecommendation_similar(self, productId: str) -> object:
        """GET /api/v1/recommendations/similar/{productId} · operationId: aiRecommendation_similar · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/recommendations/similar/{productId}", path_params={"productId": productId})

    def refund_listRefunds(self) -> object:
        """GET /api/v1/refunds · operationId: refund_listRefunds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/refunds")

    def refund_requestRefund(self, body: object) -> object:
        """POST /api/v1/refunds · operationId: refund_requestRefund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/refunds", body=body)

    def refund_approveRefund(self, id: str, body: object) -> object:
        """PUT /api/v1/refunds/{id}/approve · operationId: refund_approveRefund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/refunds/{id}/approve", path_params={"id": id}, body=body)

    def refund_rejectRefund(self, id: str, body: object) -> object:
        """PUT /api/v1/refunds/{id}/reject · operationId: refund_rejectRefund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/refunds/{id}/reject", path_params={"id": id}, body=body)

    def reliabilityPlatform_listBudgets(self) -> object:
        """GET /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_listBudgets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/reliability/error-budgets")

    def reliabilityPlatform_upsertBudget(self, body: object) -> object:
        """POST /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_upsertBudget · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reliability/error-budgets", body=body)

    def reliabilityPlatform_listRcas(self) -> object:
        """GET /api/v1/reliability/rcas · operationId: reliabilityPlatform_listRcas · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/reliability/rcas")

    def reliabilityPlatform_createRca(self, body: object) -> object:
        """POST /api/v1/reliability/rcas · operationId: reliabilityPlatform_createRca · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reliability/rcas", body=body)

    def futureReadyStandards_listStandards(self) -> object:
        """GET /api/v1/reserved-standards · operationId: futureReadyStandards_listStandards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/reserved-standards")

    def futureReadyStandards_updateNotes(self, id: str, body: object) -> object:
        """PATCH /api/v1/reserved-standards/{id}/notes · operationId: futureReadyStandards_updateNotes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/reserved-standards/{id}/notes", path_params={"id": id}, body=body)

    def futureReadyStandards_updateStatus(self, id: str, body: object) -> object:
        """PATCH /api/v1/reserved-standards/{id}/status · operationId: futureReadyStandards_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/reserved-standards/{id}/status", path_params={"id": id}, body=body)

    def futureReadyStandards_seedStandards(self, body: object) -> object:
        """POST /api/v1/reserved-standards/seed · operationId: futureReadyStandards_seedStandards · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reserved-standards/seed", body=body)

    def retail_listBranches(self) -> object:
        """GET /api/v1/retail/branches · operationId: retail_listBranches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/branches")

    def retail_createBranch(self, body: object) -> object:
        """POST /api/v1/retail/branches · operationId: retail_createBranch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/branches", body=body)

    def retail_updateBranch(self, id: str, body: object) -> object:
        """PUT /api/v1/retail/branches/{id} · operationId: retail_updateBranch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/retail/branches/{id}", path_params={"id": id}, body=body)

    def retail_listCashiers(self) -> object:
        """GET /api/v1/retail/cashiers · operationId: retail_listCashiers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/cashiers")

    def retail_createCashier(self, body: object) -> object:
        """POST /api/v1/retail/cashiers · operationId: retail_createCashier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/cashiers", body=body)

    def retail_setCashierStatus(self, id: str, body: object) -> object:
        """PATCH /api/v1/retail/cashiers/{id}/status · operationId: retail_setCashierStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/retail/cashiers/{id}/status", path_params={"id": id}, body=body)

    def retail_seedDemo(self, body: object) -> object:
        """POST /api/v1/retail/demo/seed · operationId: retail_seedDemo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/demo/seed", body=body)

    def retail_listReceipts(self) -> object:
        """GET /api/v1/retail/goods-receipts · operationId: retail_listReceipts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/goods-receipts")

    def retail_listInventory(self) -> object:
        """GET /api/v1/retail/inventory · operationId: retail_listInventory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/inventory")

    def retail_availability(self) -> object:
        """GET /api/v1/retail/inventory/availability · operationId: retail_availability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/inventory/availability")

    def retail_listMovements(self) -> object:
        """GET /api/v1/retail/inventory/movements · operationId: retail_listMovements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/inventory/movements")

    def retail_setStock(self, body: object) -> object:
        """PUT /api/v1/retail/inventory/stock · operationId: retail_setStock · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/retail/inventory/stock", body=body)

    def retail_myCashier(self) -> object:
        """GET /api/v1/retail/pos-session · operationId: retail_myCashier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/pos-session")

    def retail_listPos(self) -> object:
        """GET /api/v1/retail/purchase-orders · operationId: retail_listPos · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/purchase-orders")

    def retail_createPo(self, body: object) -> object:
        """POST /api/v1/retail/purchase-orders · operationId: retail_createPo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/purchase-orders", body=body)

    def retail_advancePo(self, id: str, body: object) -> object:
        """POST /api/v1/retail/purchase-orders/{id}/advance · operationId: retail_advancePo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/purchase-orders/{id}/advance", path_params={"id": id}, body=body)

    def retail_receivePo(self, id: str, body: object) -> object:
        """POST /api/v1/retail/purchase-orders/{id}/receive · operationId: retail_receivePo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/purchase-orders/{id}/receive", path_params={"id": id}, body=body)

    def retail_discrepancies(self) -> object:
        """GET /api/v1/retail/reports/discrepancies · operationId: retail_discrepancies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/reports/discrepancies")

    def retail_productPerformance(self) -> object:
        """GET /api/v1/retail/reports/products · operationId: retail_productPerformance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/reports/products")

    def retail_salesOverview(self) -> object:
        """GET /api/v1/retail/reports/sales · operationId: retail_salesOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/reports/sales")

    def retail_inventoryValuation(self) -> object:
        """GET /api/v1/retail/reports/valuation · operationId: retail_inventoryValuation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/reports/valuation")

    def retail_listReturns(self) -> object:
        """GET /api/v1/retail/returns · operationId: retail_listReturns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/returns")

    def retail_get_shifts(self) -> object:
        """GET /api/v1/retail/shifts · operationId: retail_get_shifts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/shifts")

    def retail_listStores(self) -> object:
        """GET /api/v1/retail/stores · operationId: retail_listStores · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/stores")

    def retail_createStore(self, body: object) -> object:
        """POST /api/v1/retail/stores · operationId: retail_createStore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/stores", body=body)

    def retail_updateStore(self, id: str, body: object) -> object:
        """PUT /api/v1/retail/stores/{id} · operationId: retail_updateStore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/retail/stores/{id}", path_params={"id": id}, body=body)

    def retail_supplierReturn(self, body: object) -> object:
        """POST /api/v1/retail/supplier-returns · operationId: retail_supplierReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/supplier-returns", body=body)

    def retail_listSuppliers(self) -> object:
        """GET /api/v1/retail/suppliers · operationId: retail_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/suppliers")

    def retail_createSupplier(self, body: object) -> object:
        """POST /api/v1/retail/suppliers · operationId: retail_createSupplier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/suppliers", body=body)

    def retail_updateSupplier(self, id: str, body: object) -> object:
        """PUT /api/v1/retail/suppliers/{id} · operationId: retail_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/retail/suppliers/{id}", path_params={"id": id}, body=body)

    def retail_listTerminals(self) -> object:
        """GET /api/v1/retail/terminals · operationId: retail_listTerminals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/terminals")

    def retail_registerTerminal(self, body: object) -> object:
        """POST /api/v1/retail/terminals · operationId: retail_registerTerminal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/terminals", body=body)

    def retail_setTerminalStatus(self, id: str, body: object) -> object:
        """PATCH /api/v1/retail/terminals/{id}/status · operationId: retail_setTerminalStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/retail/terminals/{id}/status", path_params={"id": id}, body=body)

    def retail_listTransactions(self) -> object:
        """GET /api/v1/retail/transactions · operationId: retail_listTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/transactions")

    def retail_listTransfers(self) -> object:
        """GET /api/v1/retail/transfers · operationId: retail_listTransfers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/retail/transfers")

    def retail_createTransfer(self, body: object) -> object:
        """POST /api/v1/retail/transfers · operationId: retail_createTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/transfers", body=body)

    def retail_advanceTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/retail/transfers/{id}/advance · operationId: retail_advanceTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/retail/transfers/{id}/advance", path_params={"id": id}, body=body)

    def returnRequest_listReturns(self) -> object:
        """GET /api/v1/returns · operationId: returnRequest_listReturns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/returns")

    def returnRequest_createReturn(self, body: object) -> object:
        """POST /api/v1/returns · operationId: returnRequest_createReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/returns", body=body)

    def returnRequest_inspect(self, id: str, body: object) -> object:
        """POST /api/v1/returns/{id}/inspect · operationId: returnRequest_inspect · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/returns/{id}/inspect", path_params={"id": id}, body=body)

    def returnRequest_label(self, id: str, body: object) -> object:
        """POST /api/v1/returns/{id}/label · operationId: returnRequest_label · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/returns/{id}/label", path_params={"id": id}, body=body)

    def returnRequest_transition(self, id: str, body: object) -> object:
        """POST /api/v1/returns/{id}/transition · operationId: returnRequest_transition · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/returns/{id}/transition", path_params={"id": id}, body=body)

    def revenueGuardian_listActivities(self) -> object:
        """GET /api/v1/revenue-guardian/activities · operationId: revenueGuardian_listActivities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/activities")

    def revenueGuardian_recordActivity(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/activities · operationId: revenueGuardian_recordActivity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/activities", body=body)

    def revenueGuardian_listAging(self) -> object:
        """GET /api/v1/revenue-guardian/aging · operationId: revenueGuardian_listAging · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/aging")

    def revenueGuardian_recordAging(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/aging · operationId: revenueGuardian_recordAging · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/aging", body=body)

    def revenueGuardian_listCases(self) -> object:
        """GET /api/v1/revenue-guardian/cases · operationId: revenueGuardian_listCases · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/cases")

    def revenueGuardian_createCase(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/cases · operationId: revenueGuardian_createCase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/cases", body=body)

    def revenueGuardian_updateCase(self, id: str, body: object) -> object:
        """PATCH /api/v1/revenue-guardian/cases/{id} · operationId: revenueGuardian_updateCase · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/revenue-guardian/cases/{id}", path_params={"id": id}, body=body)

    def revenueGuardian_getConfig(self) -> object:
        """GET /api/v1/revenue-guardian/config · operationId: revenueGuardian_getConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/config")

    def revenueGuardian_upsertConfig(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/config · operationId: revenueGuardian_upsertConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/config", body=body)

    def revenueGuardian_dashboard(self) -> object:
        """GET /api/v1/revenue-guardian/dashboard · operationId: revenueGuardian_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/dashboard")

    def revenueGuardian_listSummaries(self) -> object:
        """GET /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_listSummaries · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/executive-summaries")

    def revenueGuardian_createSummary(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_createSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/executive-summaries", body=body)

    def revenueGuardian_listForecasts(self) -> object:
        """GET /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_listForecasts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/forecasts")

    def revenueGuardian_upsertForecast(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/forecasts", body=body)

    def revenueGuardian_listLeakage(self) -> object:
        """GET /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_listLeakage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/leakage")

    def revenueGuardian_createLeakage(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_createLeakage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/leakage", body=body)

    def revenueGuardian_resolveLeakage(self, id: str, body: object) -> object:
        """POST /api/v1/revenue-guardian/leakage/{id}/resolve · operationId: revenueGuardian_resolveLeakage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/leakage/{id}/resolve", path_params={"id": id}, body=body)

    def revenueGuardian_listProfiles(self) -> object:
        """GET /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_listProfiles · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/profiles")

    def revenueGuardian_upsertProfile(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/profiles", body=body)

    def revenueGuardian_updateRisk(self, customerId: str, body: object) -> object:
        """POST /api/v1/revenue-guardian/profiles/{customerId}/risk · operationId: revenueGuardian_updateRisk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/profiles/{customerId}/risk", path_params={"customerId": customerId}, body=body)

    def revenueGuardian_listPromises(self) -> object:
        """GET /api/v1/revenue-guardian/promises · operationId: revenueGuardian_listPromises · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/promises")

    def revenueGuardian_createPromise(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/promises · operationId: revenueGuardian_createPromise · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/promises", body=body)

    def revenueGuardian_monitorPromises(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/promises/monitor · operationId: revenueGuardian_monitorPromises · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/promises/monitor", body=body)

    def revenueGuardian_listRecommendations(self) -> object:
        """GET /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_listRecommendations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/recommendations")

    def revenueGuardian_createRecommendation(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_createRecommendation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/recommendations", body=body)

    def revenueGuardian_listWorkforce(self) -> object:
        """GET /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_listWorkforce · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/revenue-guardian/workforce")

    def revenueGuardian_registerWorkforce(self, body: object) -> object:
        """POST /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/revenue-guardian/workforce", body=body)

    def review_createReview(self, body: object) -> object:
        """POST /api/v1/reviews · operationId: review_createReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reviews", body=body)

    def review_updateReview(self, id: str, body: object) -> object:
        """PUT /api/v1/reviews/{id} · operationId: review_updateReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/reviews/{id}", path_params={"id": id}, body=body)

    def review_deleteReview(self, id: str) -> object:
        """DELETE /api/v1/reviews/{id} · operationId: review_deleteReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/reviews/{id}", path_params={"id": id})

    def review_toggleHelpful(self, id: str, body: object) -> object:
        """POST /api/v1/reviews/{id}/helpful · operationId: review_toggleHelpful · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reviews/{id}/helpful", path_params={"id": id}, body=body)

    def review_replyToReview(self, id: str, body: object) -> object:
        """POST /api/v1/reviews/{id}/reply · operationId: review_replyToReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reviews/{id}/reply", path_params={"id": id}, body=body)

    def review_adminSetReviewStatus(self, id: str, body: object) -> object:
        """PUT /api/v1/reviews/admin/{id}/status · operationId: review_adminSetReviewStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/reviews/admin/{id}/status", path_params={"id": id}, body=body)

    def review_adminListReviews(self) -> object:
        """GET /api/v1/reviews/admin/all · operationId: review_adminListReviews · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/reviews/admin/all")

    def review_listMyReviews(self) -> object:
        """GET /api/v1/reviews/me · operationId: review_listMyReviews · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/reviews/me")

    def review_listProductReviews(self, productId: str) -> object:
        """GET /api/v1/reviews/product/{productId} · operationId: review_listProductReviews · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/reviews/product/{productId}", path_params={"productId": productId})

    def review_uploadReviewPhoto(self, body: object) -> object:
        """POST /api/v1/reviews/upload-photo · operationId: review_uploadReviewPhoto · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/reviews/upload-photo", body=body)

    def search_search(self) -> object:
        """GET /api/v1/search · operationId: search_search · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/search")

    def searchIntelligence_recordAnalytics(self, body: object) -> object:
        """POST /api/v1/search-intelligence/analytics · operationId: searchIntelligence_recordAnalytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search-intelligence/analytics", body=body)

    def searchIntelligence_listIndexes(self) -> object:
        """GET /api/v1/search-intelligence/index · operationId: searchIntelligence_listIndexes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/search-intelligence/index")

    def searchIntelligence_createIndex(self, body: object) -> object:
        """POST /api/v1/search-intelligence/index · operationId: searchIntelligence_createIndex · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search-intelligence/index", body=body)

    def searchIntelligence_saveSearch(self, body: object) -> object:
        """POST /api/v1/search-intelligence/saved · operationId: searchIntelligence_saveSearch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search-intelligence/saved", body=body)

    def searchIntelligence_createSuggestion(self, body: object) -> object:
        """POST /api/v1/search-intelligence/suggestions · operationId: searchIntelligence_createSuggestion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search-intelligence/suggestions", body=body)

    def searchIntelligence_createSynonym(self, body: object) -> object:
        """POST /api/v1/search-intelligence/synonyms · operationId: searchIntelligence_createSynonym · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search-intelligence/synonyms", body=body)

    def search_autocomplete(self) -> object:
        """GET /api/v1/search/autocomplete · operationId: search_autocomplete · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/search/autocomplete")

    def search_barcodeSearch(self, body: object) -> object:
        """POST /api/v1/search/barcode · operationId: search_barcodeSearch · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/search/barcode", body=body)

    def search_barcodeDecode(self, body: object) -> object:
        """POST /api/v1/search/barcode/decode · operationId: search_barcodeDecode · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/search/barcode/decode", body=body)

    def search_barcodeValidate(self) -> object:
        """GET /api/v1/search/barcode/validate · operationId: search_barcodeValidate · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/search/barcode/validate")

    def search_listProductBarcodes(self) -> object:
        """GET /api/v1/search/barcodes · operationId: search_listProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/search/barcodes")

    def search_setProductBarcodes(self, body: object) -> object:
        """PUT /api/v1/search/barcodes · operationId: search_setProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/search/barcodes", body=body)

    def search_checkBarcodeAvailability(self) -> object:
        """GET /api/v1/search/barcodes/availability · operationId: search_checkBarcodeAvailability · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/search/barcodes/availability")

    def search_capabilities(self) -> object:
        """GET /api/v1/search/capabilities · operationId: search_capabilities · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/search/capabilities")

    def search_recordClick(self, body: object) -> object:
        """POST /api/v1/search/click · operationId: search_recordClick · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/search/click", body=body)

    def search_recentSearches(self) -> object:
        """GET /api/v1/search/history · operationId: search_recentSearches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/search/history")

    def search_clearSearchHistory(self) -> object:
        """DELETE /api/v1/search/history · operationId: search_clearSearchHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/search/history")

    def search_imageSearch(self, body: object) -> object:
        """POST /api/v1/search/image · operationId: search_imageSearch · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/search/image", body=body)

    def search_indexProductImage(self, body: object) -> object:
        """POST /api/v1/search/image/index · operationId: search_indexProductImage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search/image/index", body=body)

    def search_reindexAllImages(self, body: object) -> object:
        """POST /api/v1/search/image/reindex · operationId: search_reindexAllImages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/search/image/reindex", body=body)

    def search_measurementSummary(self) -> object:
        """GET /api/v1/search/measurement · operationId: search_measurementSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/search/measurement")

    def search_trending(self) -> object:
        """GET /api/v1/search/trending · operationId: search_trending · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/search/trending")

    def search_unifiedSearch(self) -> object:
        """GET /api/v1/search/unified · operationId: search_unifiedSearch · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/search/unified")

    def search_voiceSearch(self, body: object) -> object:
        """POST /api/v1/search/voice · operationId: search_voiceSearch · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/search/voice", body=body)

    def secretsKeyManagement_listCertificates(self) -> object:
        """GET /api/v1/secrets/certificates · operationId: secretsKeyManagement_listCertificates · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/secrets/certificates")

    def secretsKeyManagement_createCertificate(self, body: object) -> object:
        """POST /api/v1/secrets/certificates · operationId: secretsKeyManagement_createCertificate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/secrets/certificates", body=body)

    def secretsKeyManagement_listKeys(self) -> object:
        """GET /api/v1/secrets/keys · operationId: secretsKeyManagement_listKeys · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/secrets/keys")

    def secretsKeyManagement_createKey(self, body: object) -> object:
        """POST /api/v1/secrets/keys · operationId: secretsKeyManagement_createKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/secrets/keys", body=body)

    def secretsKeyManagement_listRotationPolicies(self) -> object:
        """GET /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_listRotationPolicies · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/secrets/rotation-policies")

    def secretsKeyManagement_createRotationPolicy(self, body: object) -> object:
        """POST /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_createRotationPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/secrets/rotation-policies", body=body)

    def secretsKeyManagement_listSecrets(self) -> object:
        """GET /api/v1/secrets/secrets · operationId: secretsKeyManagement_listSecrets · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/secrets/secrets")

    def secretsKeyManagement_storeSecret(self, body: object) -> object:
        """POST /api/v1/secrets/secrets · operationId: secretsKeyManagement_storeSecret · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/secrets/secrets", body=body)

    def securityComm_moderatorAction(self, body: object) -> object:
        """POST /api/v1/security-comm/actions · operationId: securityComm_moderatorAction · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/actions", body=body)

    def securityComm_addAttachment(self, body: object) -> object:
        """POST /api/v1/security-comm/attachments · operationId: securityComm_addAttachment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/attachments", body=body)

    def securityComm_addRecording(self, id: str, body: object) -> object:
        """POST /api/v1/security-comm/calls/{id}/recordings · operationId: securityComm_addRecording · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/calls/{id}/recordings", path_params={"id": id}, body=body)

    def securityComm_startVideo(self, body: object) -> object:
        """POST /api/v1/security-comm/calls/video · operationId: securityComm_startVideo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/calls/video", body=body)

    def securityComm_endVideo(self, id: str, body: object) -> object:
        """PUT /api/v1/security-comm/calls/video/{id}/end · operationId: securityComm_endVideo · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/security-comm/calls/video/{id}/end", path_params={"id": id}, body=body)

    def securityComm_startVoice(self, body: object) -> object:
        """POST /api/v1/security-comm/calls/voice · operationId: securityComm_startVoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/calls/voice", body=body)

    def securityComm_endVoice(self, id: str, body: object) -> object:
        """PUT /api/v1/security-comm/calls/voice/{id}/end · operationId: securityComm_endVoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/security-comm/calls/voice/{id}/end", path_params={"id": id}, body=body)

    def securityComm_createInvestigation(self, body: object) -> object:
        """POST /api/v1/security-comm/investigations · operationId: securityComm_createInvestigation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/investigations", body=body)

    def securityComm_listReports(self) -> object:
        """GET /api/v1/security-comm/reports · operationId: securityComm_listReports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security-comm/reports")

    def securityComm_report(self, body: object) -> object:
        """POST /api/v1/security-comm/reports · operationId: securityComm_report · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/reports", body=body)

    def securityComm_resolveReport(self, id: str, body: object) -> object:
        """PUT /api/v1/security-comm/reports/{id}/resolve · operationId: securityComm_resolveReport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/security-comm/reports/{id}/resolve", path_params={"id": id}, body=body)

    def securityComm_scanContent(self, body: object) -> object:
        """POST /api/v1/security-comm/scan · operationId: securityComm_scanContent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-comm/scan", body=body)

    def securityReview_getReviewCenter(self) -> object:
        """GET /api/v1/security-review · operationId: securityReview_getReviewCenter · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security-review")

    def securityReview_listAuditTrail(self) -> object:
        """GET /api/v1/security-review/audit · operationId: securityReview_listAuditTrail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security-review/audit")

    def securityReview_verifyAuditTrail(self, body: object) -> object:
        """POST /api/v1/security-review/audit/verify · operationId: securityReview_verifyAuditTrail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/audit/verify", body=body)

    def securityReview_decideDestination(self, changeUid: str, body: object) -> object:
        """POST /api/v1/security-review/destinations/{changeUid}/decision · operationId: securityReview_decideDestination · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/destinations/{changeUid}/decision", path_params={"changeUid": changeUid}, body=body)

    def securityReview_listPaymentHolds(self) -> object:
        """GET /api/v1/security-review/holds · operationId: securityReview_listPaymentHolds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security-review/holds")

    def securityReview_decideHold(self, holdUid: str, body: object) -> object:
        """POST /api/v1/security-review/holds/{holdUid}/decision · operationId: securityReview_decideHold · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/holds/{holdUid}/decision", path_params={"holdUid": holdUid}, body=body)

    def securityReview_createPinChallenge(self, body: object) -> object:
        """POST /api/v1/security-review/pin/challenge · operationId: securityReview_createPinChallenge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/pin/challenge", body=body)

    def securityReview_verifyPinChallenge(self, challengeUid: str, body: object) -> object:
        """POST /api/v1/security-review/pin/challenge/{challengeUid}/verify · operationId: securityReview_verifyPinChallenge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/pin/challenge/{challengeUid}/verify", path_params={"challengeUid": challengeUid}, body=body)

    def securityReview_getPinStatus(self, body: object) -> object:
        """POST /api/v1/security-review/pin/status · operationId: securityReview_getPinStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/pin/status", body=body)

    def securityReview_verifyPin(self, body: object) -> object:
        """POST /api/v1/security-review/pin/verify · operationId: securityReview_verifyPin · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/pin/verify", body=body)

    def securityReview_triggerProtection(self, body: object) -> object:
        """POST /api/v1/security-review/protection/trigger · operationId: securityReview_triggerProtection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/protection/trigger", body=body)

    def securityReview_assignStaffRole(self, body: object) -> object:
        """POST /api/v1/security-review/staff/role · operationId: securityReview_assignStaffRole · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/staff/role", body=body)

    def securityReview_createChallenge(self, body: object) -> object:
        """POST /api/v1/security-review/support/challenges · operationId: securityReview_createChallenge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/support/challenges", body=body)

    def securityReview_submitChallenge(self, challengeUid: str, body: object) -> object:
        """POST /api/v1/security-review/support/challenges/{challengeUid}/verify · operationId: securityReview_submitChallenge · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/support/challenges/{challengeUid}/verify", path_params={"challengeUid": challengeUid}, body=body)

    def securityReview_locateForSupport(self, body: object) -> object:
        """POST /api/v1/security-review/support/locate · operationId: securityReview_locateForSupport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/support/locate", body=body)

    def securityReview_listSessions(self) -> object:
        """GET /api/v1/security-review/support/sessions · operationId: securityReview_listSessions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security-review/support/sessions")

    def securityReview_post_support_sessions(self, body: object) -> object:
        """POST /api/v1/security-review/support/sessions · operationId: securityReview_post_support_sessions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/support/sessions", body=body)

    def securityReview_endSession(self, sessionUid: str, body: object) -> object:
        """POST /api/v1/security-review/support/sessions/{sessionUid}/end · operationId: securityReview_endSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security-review/support/sessions/{sessionUid}/end", path_params={"sessionUid": sessionUid}, body=body)

    def securityReview_get_support_sessions_account_area(self, area: str) -> object:
        """GET /api/v1/security-review/support/sessions/account/{area} · operationId: securityReview_get_support_sessions_account_area · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security-review/support/sessions/account/{area}", path_params={"area": area})

    def security_confirmTwoFactorSetup(self, body: object) -> object:
        """POST /api/v1/security/2fa/confirm · operationId: security_confirmTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security/2fa/confirm", body=body)

    def security_disableTwoFactor(self, body: object) -> object:
        """POST /api/v1/security/2fa/disable · operationId: security_disableTwoFactor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security/2fa/disable", body=body)

    def security_startTwoFactorSetup(self, body: object) -> object:
        """POST /api/v1/security/2fa/setup · operationId: security_startTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/security/2fa/setup", body=body)

    def security_getTwoFactorStatus(self) -> object:
        """GET /api/v1/security/2fa/status · operationId: security_getTwoFactorStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security/2fa/status")

    def security_adminIpOverview(self) -> object:
        """GET /api/v1/security/admin/ip-overview · operationId: security_adminIpOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security/admin/ip-overview")

    def security_getDevices(self) -> object:
        """GET /api/v1/security/devices · operationId: security_getDevices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security/devices")

    def security_revokeDevice(self, id: str) -> object:
        """DELETE /api/v1/security/devices/{id} · operationId: security_revokeDevice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/security/devices/{id}", path_params={"id": id})

    def security_getLoginActivity(self) -> object:
        """GET /api/v1/security/login-activity · operationId: security_getLoginActivity · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/security/login-activity")

    def seoIntelligence_audit(self) -> object:
        """GET /api/v1/seo-intelligence/audit · operationId: seoIntelligence_audit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/seo-intelligence/audit")

    def seoIntelligence_getProductSeo(self, productId: str) -> object:
        """GET /api/v1/seo-intelligence/products/{productId} · operationId: seoIntelligence_getProductSeo · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/seo-intelligence/products/{productId}", path_params={"productId": productId})

    def seoIntelligence_getSecurityConfig(self) -> object:
        """GET /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_getSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/seo-intelligence/security-config")

    def seoIntelligence_updateSecurityConfig(self, body: object) -> object:
        """PUT /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_updateSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/seo-intelligence/security-config", body=body)

    def seoIntelligence_getSeoSettings(self) -> object:
        """GET /api/v1/seo-intelligence/settings · operationId: seoIntelligence_getSeoSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/seo-intelligence/settings")

    def seoIntelligence_updateSeoSetting(self, body: object) -> object:
        """PUT /api/v1/seo-intelligence/settings · operationId: seoIntelligence_updateSeoSetting · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/seo-intelligence/settings", body=body)

    def seoIntelligence_sitemap(self) -> object:
        """GET /api/v1/seo-intelligence/sitemap · operationId: seoIntelligence_sitemap · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/seo-intelligence/sitemap")

    def shipment_createShipment(self, body: object) -> object:
        """POST /api/v1/shipments · operationId: shipment_createShipment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/shipments", body=body)

    def shipment_getShipment(self, id: str) -> object:
        """GET /api/v1/shipments/{id} · operationId: shipment_getShipment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/shipments/{id}", path_params={"id": id})

    def shipment_assignDriver(self, id: str, body: object) -> object:
        """POST /api/v1/shipments/{id}/assign · operationId: shipment_assignDriver · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/shipments/{id}/assign", path_params={"id": id}, body=body)

    def shipment_uploadProof(self, id: str, body: object) -> object:
        """POST /api/v1/shipments/{id}/proof · operationId: shipment_uploadProof · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/shipments/{id}/proof", path_params={"id": id}, body=body)

    def shipment_updateStatus(self, id: str, body: object) -> object:
        """PUT /api/v1/shipments/{id}/status · operationId: shipment_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/shipments/{id}/status", path_params={"id": id}, body=body)

    def shipment_deliveryJobs(self) -> object:
        """GET /api/v1/shipments/driver/jobs · operationId: shipment_deliveryJobs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/shipments/driver/jobs")

    def shipment_getByOrder(self, orderId: str) -> object:
        """GET /api/v1/shipments/order/{orderId} · operationId: shipment_getByOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/shipments/order/{orderId}", path_params={"orderId": orderId})

    def shipment_track(self, trackingNumber: str) -> object:
        """GET /api/v1/shipments/track/{trackingNumber} · operationId: shipment_track · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/shipments/track/{trackingNumber}", path_params={"trackingNumber": trackingNumber})

    def shipment_vendorShipments(self) -> object:
        """GET /api/v1/shipments/vendor/all · operationId: shipment_vendorShipments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/shipments/vendor/all")

    def showLove_sendLove(self, body: object) -> object:
        """POST /api/v1/show-love/gift · operationId: showLove_sendLove · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/show-love/gift", body=body)

    def showLove_likeProduct(self, productId: str, body: object) -> object:
        """POST /api/v1/show-love/products/{productId}/like · operationId: showLove_likeProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/show-love/products/{productId}/like", path_params={"productId": productId}, body=body)

    def showLove_unlikeProduct(self, productId: str) -> object:
        """DELETE /api/v1/show-love/products/{productId}/like · operationId: showLove_unlikeProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/show-love/products/{productId}/like", path_params={"productId": productId})

    def showLove_loveReceived(self) -> object:
        """GET /api/v1/show-love/received · operationId: showLove_loveReceived · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/show-love/received")

    def showLove_followVendor(self, vendorId: str, body: object) -> object:
        """POST /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_followVendor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/show-love/vendors/{vendorId}/follow", path_params={"vendorId": vendorId}, body=body)

    def showLove_unfollowVendor(self, vendorId: str) -> object:
        """DELETE /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_unfollowVendor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/show-love/vendors/{vendorId}/follow", path_params={"vendorId": vendorId})

    def businessSimulation_runScenario(self, body: object) -> object:
        """POST /api/v1/simulation/runs · operationId: businessSimulation_runScenario · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/simulation/runs", body=body)

    def businessSimulation_listScenarios(self) -> object:
        """GET /api/v1/simulation/scenarios · operationId: businessSimulation_listScenarios · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/simulation/scenarios")

    def businessSimulation_createScenario(self, body: object) -> object:
        """POST /api/v1/simulation/scenarios · operationId: businessSimulation_createScenario · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/simulation/scenarios", body=body)

    def businessSimulation_listRuns(self, scenarioId: str) -> object:
        """GET /api/v1/simulation/scenarios/{scenarioId}/runs · operationId: businessSimulation_listRuns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/simulation/scenarios/{scenarioId}/runs", path_params={"scenarioId": scenarioId})

    def smmPanel_adminListOrders(self) -> object:
        """GET /api/v1/smm/admin/orders · operationId: smmPanel_adminListOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/orders")

    def smmPanel_adminListProviders(self) -> object:
        """GET /api/v1/smm/admin/providers · operationId: smmPanel_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/providers")

    def smmPanel_adminUpsertProvider(self, body: object) -> object:
        """PUT /api/v1/smm/admin/providers · operationId: smmPanel_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/smm/admin/providers", body=body)

    def smmPanel_adminDeleteProvider(self, id: str) -> object:
        """DELETE /api/v1/smm/admin/providers/{id} · operationId: smmPanel_adminDeleteProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/smm/admin/providers/{id}", path_params={"id": id})

    def smmPanel_adminProviderDeletionImpact(self, id: str) -> object:
        """GET /api/v1/smm/admin/providers/{id}/impact · operationId: smmPanel_adminProviderDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/providers/{id}/impact", path_params={"id": id})

    def smmPanel_adminSyncProviderBalance(self, id: str, body: object) -> object:
        """POST /api/v1/smm/admin/providers/{id}/sync-balance · operationId: smmPanel_adminSyncProviderBalance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/admin/providers/{id}/sync-balance", path_params={"id": id}, body=body)

    def smmPanel_adminSyncProviderServices(self, id: str, body: object) -> object:
        """POST /api/v1/smm/admin/providers/{id}/sync-services · operationId: smmPanel_adminSyncProviderServices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/admin/providers/{id}/sync-services", path_params={"id": id}, body=body)

    def smmPanel_adminListServices(self) -> object:
        """GET /api/v1/smm/admin/services · operationId: smmPanel_adminListServices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/services")

    def smmPanel_adminDeleteAllServices(self) -> object:
        """DELETE /api/v1/smm/admin/services · operationId: smmPanel_adminDeleteAllServices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/smm/admin/services")

    def smmPanel_adminUpdateService(self, id: str, body: object) -> object:
        """PATCH /api/v1/smm/admin/services/{id} · operationId: smmPanel_adminUpdateService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/smm/admin/services/{id}", path_params={"id": id}, body=body)

    def smmPanel_adminCatalogDeletionImpact(self) -> object:
        """GET /api/v1/smm/admin/services/impact · operationId: smmPanel_adminCatalogDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/services/impact")

    def smmPanel_adminStats(self) -> object:
        """GET /api/v1/smm/admin/stats · operationId: smmPanel_adminStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/stats")

    def smmPanel_adminRunSweep(self, body: object) -> object:
        """POST /api/v1/smm/admin/sweep · operationId: smmPanel_adminRunSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/admin/sweep", body=body)

    def smmPanel_adminRunAvgTimeSweep(self, body: object) -> object:
        """POST /api/v1/smm/admin/sweep/avg-time · operationId: smmPanel_adminRunAvgTimeSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/admin/sweep/avg-time", body=body)

    def smmPanel_adminRunSubscriptionSweep(self, body: object) -> object:
        """POST /api/v1/smm/admin/sweep/subscriptions · operationId: smmPanel_adminRunSubscriptionSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/admin/sweep/subscriptions", body=body)

    def smmPanel_adminListUserPrices(self, userId: str) -> object:
        """GET /api/v1/smm/admin/users/{userId}/prices · operationId: smmPanel_adminListUserPrices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/admin/users/{userId}/prices", path_params={"userId": userId})

    def smmPanel_adminSetUserPrice(self, body: object) -> object:
        """PUT /api/v1/smm/admin/users/prices · operationId: smmPanel_adminSetUserPrice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/smm/admin/users/prices", body=body)

    def smmPanel_listFavorites(self) -> object:
        """GET /api/v1/smm/favorites · operationId: smmPanel_listFavorites · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/favorites")

    def smmPanel_toggleFavorite(self, id: str, body: object) -> object:
        """POST /api/v1/smm/favorites/{id} · operationId: smmPanel_toggleFavorite · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/favorites/{id}", path_params={"id": id}, body=body)

    def smmPanel_listMyOrders(self) -> object:
        """GET /api/v1/smm/orders · operationId: smmPanel_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/orders")

    def smmPanel_placeOrder(self, body: object) -> object:
        """POST /api/v1/smm/orders · operationId: smmPanel_placeOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/orders", body=body)

    def smmPanel_cancelOrder(self, id: str, body: object) -> object:
        """POST /api/v1/smm/orders/{id}/cancel · operationId: smmPanel_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/orders/{id}/cancel", path_params={"id": id}, body=body)

    def smmPanel_refillOrder(self, id: str, body: object) -> object:
        """POST /api/v1/smm/orders/{id}/refill · operationId: smmPanel_refillOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/orders/{id}/refill", path_params={"id": id}, body=body)

    def smmPanel_syncMyOrder(self, id: str, body: object) -> object:
        """POST /api/v1/smm/orders/{id}/sync · operationId: smmPanel_syncMyOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/orders/{id}/sync", path_params={"id": id}, body=body)

    def smmPanel_massOrder(self, body: object) -> object:
        """POST /api/v1/smm/orders/mass · operationId: smmPanel_massOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/orders/mass", body=body)

    def smmPanel_issueResellerKey(self, body: object) -> object:
        """POST /api/v1/smm/reseller/keys · operationId: smmPanel_issueResellerKey · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/reseller/keys", body=body)

    def smmPanel_listServices(self) -> object:
        """GET /api/v1/smm/services · operationId: smmPanel_listServices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/services")

    def smmPanel_quote(self, body: object) -> object:
        """POST /api/v1/smm/services/quote · operationId: smmPanel_quote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/services/quote", body=body)

    def smmPanel_listSubscriptions(self) -> object:
        """GET /api/v1/smm/subscriptions · operationId: smmPanel_listSubscriptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/smm/subscriptions")

    def smmPanel_createSubscription(self, body: object) -> object:
        """POST /api/v1/smm/subscriptions · operationId: smmPanel_createSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/smm/subscriptions", body=body)

    def smmPanel_updateSubscription(self, id: str, body: object) -> object:
        """PATCH /api/v1/smm/subscriptions/{id} · operationId: smmPanel_updateSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/smm/subscriptions/{id}", path_params={"id": id}, body=body)

    def sms_account_2(self) -> object:
        """GET /api/v1/sms-api/account · operationId: sms_account_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/account")

    def sms_requestAccount_2(self, body: object) -> object:
        """POST /api/v1/sms-api/account · operationId: sms_requestAccount_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/account", body=body)

    def sms_balance_2(self) -> object:
        """GET /api/v1/sms-api/balance · operationId: sms_balance_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/balance")

    def sms_campaigns_2(self) -> object:
        """GET /api/v1/sms-api/campaigns · operationId: sms_campaigns_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/campaigns")

    def sms_campaign_2(self, id: str) -> object:
        """GET /api/v1/sms-api/campaigns/{id} · operationId: sms_campaign_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/campaigns/{id}", path_params={"id": id})

    def sms_cancel_2(self, id: str, body: object) -> object:
        """POST /api/v1/sms-api/campaigns/{id}/cancel · operationId: sms_cancel_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/campaigns/{id}/cancel", path_params={"id": id}, body=body)

    def sms_lookupCampaign_2(self) -> object:
        """GET /api/v1/sms-api/campaigns/lookup · operationId: sms_lookupCampaign_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/campaigns/lookup")

    def sms_contacts_2(self) -> object:
        """GET /api/v1/sms-api/contacts · operationId: sms_contacts_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/contacts")

    def sms_saveContacts_2(self, body: object) -> object:
        """POST /api/v1/sms-api/contacts · operationId: sms_saveContacts_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/contacts", body=body)

    def sms_optOut_2(self, body: object) -> object:
        """POST /api/v1/sms-api/contacts/opt-out · operationId: sms_optOut_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/contacts/opt-out", body=body)

    def sms_submit_2(self, body: object) -> object:
        """POST /api/v1/sms-api/messages · operationId: sms_submit_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/messages", body=body)

    def sms_message_2(self, id: str) -> object:
        """GET /api/v1/sms-api/messages/{id} · operationId: sms_message_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/messages/{id}", path_params={"id": id})

    def sms_quote_2(self, body: object) -> object:
        """POST /api/v1/sms-api/quote · operationId: sms_quote_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/quote", body=body)

    def sms_sandboxValidate(self, body: object) -> object:
        """POST /api/v1/sms-api/sandbox/validate · operationId: sms_sandboxValidate · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/sandbox/validate", body=body)

    def sms_senders_2(self) -> object:
        """GET /api/v1/sms-api/sender-ids · operationId: sms_senders_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/sender-ids")

    def sms_requestSender_2(self, body: object) -> object:
        """POST /api/v1/sms-api/sender-ids · operationId: sms_requestSender_2 · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/sms-api/sender-ids", body=body)

    def sms_transactions_2(self) -> object:
        """GET /api/v1/sms-api/transactions · operationId: sms_transactions_2 · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/sms-api/transactions")

    def sms_account(self) -> object:
        """GET /api/v1/sms/account · operationId: sms_account · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/account")

    def sms_requestAccount(self, body: object) -> object:
        """POST /api/v1/sms/account · operationId: sms_requestAccount · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/account", body=body)

    def sms_accountReviews(self) -> object:
        """GET /api/v1/sms/admin/accounts · operationId: sms_accountReviews · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/accounts")

    def sms_reviewAccount(self, id: str, body: object) -> object:
        """POST /api/v1/sms/admin/accounts/{id}/review · operationId: sms_reviewAccount · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/admin/accounts/{id}/review", path_params={"id": id}, body=body)

    def sms_financeEstimate(self) -> object:
        """GET /api/v1/sms/admin/finance-estimate · operationId: sms_financeEstimate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/finance-estimate")

    def sms_issues(self) -> object:
        """GET /api/v1/sms/admin/issues · operationId: sms_issues · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/issues")

    def sms_refund(self, id: str, body: object) -> object:
        """POST /api/v1/sms/admin/messages/{id}/refund · operationId: sms_refund · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/admin/messages/{id}/refund", path_params={"id": id}, body=body)

    def sms_operations(self) -> object:
        """GET /api/v1/sms/admin/operations · operationId: sms_operations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/operations")

    def sms_prices(self) -> object:
        """GET /api/v1/sms/admin/prices · operationId: sms_prices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/prices")

    def sms_createPrice(self, body: object) -> object:
        """POST /api/v1/sms/admin/prices · operationId: sms_createPrice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/admin/prices", body=body)

    def sms_deactivatePrice(self, id: str, body: object) -> object:
        """POST /api/v1/sms/admin/prices/{id}/deactivate · operationId: sms_deactivatePrice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/admin/prices/{id}/deactivate", path_params={"id": id}, body=body)

    def sms_providerConfig(self) -> object:
        """GET /api/v1/sms/admin/provider · operationId: sms_providerConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/provider")

    def sms_saveProvider(self, body: object) -> object:
        """PUT /api/v1/sms/admin/provider · operationId: sms_saveProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/sms/admin/provider", body=body)

    def sms_approvals(self) -> object:
        """GET /api/v1/sms/admin/sender-ids · operationId: sms_approvals · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/admin/sender-ids")

    def sms_reviewSender(self, id: str, body: object) -> object:
        """POST /api/v1/sms/admin/sender-ids/{id}/review · operationId: sms_reviewSender · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/admin/sender-ids/{id}/review", path_params={"id": id}, body=body)

    def sms_balance(self) -> object:
        """GET /api/v1/sms/balance · operationId: sms_balance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/balance")

    def sms_campaigns(self) -> object:
        """GET /api/v1/sms/campaigns · operationId: sms_campaigns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/campaigns")

    def sms_submit(self, body: object) -> object:
        """POST /api/v1/sms/campaigns · operationId: sms_submit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/campaigns", body=body)

    def sms_campaign(self, id: str) -> object:
        """GET /api/v1/sms/campaigns/{id} · operationId: sms_campaign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/campaigns/{id}", path_params={"id": id})

    def sms_cancel(self, id: str, body: object) -> object:
        """POST /api/v1/sms/campaigns/{id}/cancel · operationId: sms_cancel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/campaigns/{id}/cancel", path_params={"id": id}, body=body)

    def sms_lookupCampaign(self) -> object:
        """GET /api/v1/sms/campaigns/lookup · operationId: sms_lookupCampaign · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/campaigns/lookup")

    def sms_contacts(self) -> object:
        """GET /api/v1/sms/contacts · operationId: sms_contacts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/contacts")

    def sms_saveContacts(self, body: object) -> object:
        """POST /api/v1/sms/contacts · operationId: sms_saveContacts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/contacts", body=body)

    def sms_optOut(self, body: object) -> object:
        """POST /api/v1/sms/contacts/opt-out · operationId: sms_optOut · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/contacts/opt-out", body=body)

    def sms_message(self, id: str) -> object:
        """GET /api/v1/sms/messages/{id} · operationId: sms_message · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/messages/{id}", path_params={"id": id})

    def sms_quote(self, body: object) -> object:
        """POST /api/v1/sms/quote · operationId: sms_quote · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/quote", body=body)

    def sms_senders(self) -> object:
        """GET /api/v1/sms/sender-ids · operationId: sms_senders · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/sender-ids")

    def sms_requestSender(self, body: object) -> object:
        """POST /api/v1/sms/sender-ids · operationId: sms_requestSender · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/sms/sender-ids", body=body)

    def sms_transactions(self) -> object:
        """GET /api/v1/sms/transactions · operationId: sms_transactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/sms/transactions")

    def store_getStoreSettings(self) -> object:
        """GET /api/v1/store/settings · operationId: store_getStoreSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/store/settings")

    def store_updateStoreSettings(self, body: object) -> object:
        """PUT /api/v1/store/settings · operationId: store_updateStoreSettings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/store/settings", body=body)

    def store_getStoreSettingsCategory(self, category: str) -> object:
        """GET /api/v1/store/settings/{category} · operationId: store_getStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/store/settings/{category}", path_params={"category": category})

    def store_updateStoreSettingsCategory(self, category: str, body: object) -> object:
        """PUT /api/v1/store/settings/{category} · operationId: store_updateStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/store/settings/{category}", path_params={"category": category}, body=body)

    def storefront_clearBrowsingHistory(self) -> object:
        """DELETE /api/v1/storefront/browsing-history · operationId: storefront_clearBrowsingHistory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/storefront/browsing-history")

    def storefront_getStorefrontFeed(self) -> object:
        """GET /api/v1/storefront/feed · operationId: storefront_getStorefrontFeed · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/feed")

    def storefront_getActiveHomepage(self) -> object:
        """GET /api/v1/storefront/homepage · operationId: storefront_getActiveHomepage · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/homepage")

    def storefront_listHomepages(self) -> object:
        """GET /api/v1/storefront/homepages · operationId: storefront_listHomepages · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/homepages")

    def storefront_activateHomepage(self, id: str, body: object) -> object:
        """PUT /api/v1/storefront/homepages/{id}/activate · operationId: storefront_activateHomepage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/storefront/homepages/{id}/activate", path_params={"id": id}, body=body)

    def storefront_updateHomepageConfig(self, id: str, body: object) -> object:
        """PUT /api/v1/storefront/homepages/{id}/config · operationId: storefront_updateHomepageConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/storefront/homepages/{id}/config", path_params={"id": id}, body=body)

    def storefront_getAlsoViewed(self, id: str) -> object:
        """GET /api/v1/storefront/products/{id}/also-viewed · operationId: storefront_getAlsoViewed · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/products/{id}/also-viewed", path_params={"id": id})

    def storefront_getFrequentlyBought(self, id: str) -> object:
        """GET /api/v1/storefront/products/{id}/frequently-bought · operationId: storefront_getFrequentlyBought · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/products/{id}/frequently-bought", path_params={"id": id})

    def storefront_getRecommendations(self, id: str) -> object:
        """GET /api/v1/storefront/products/{id}/recommendations · operationId: storefront_getRecommendations · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/products/{id}/recommendations", path_params={"id": id})

    def storefront_recordView(self, id: str, body: object) -> object:
        """POST /api/v1/storefront/products/{id}/view · operationId: storefront_recordView · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/storefront/products/{id}/view", path_params={"id": id}, body=body)

    def storefront_getRecentlyViewed(self) -> object:
        """GET /api/v1/storefront/recently-viewed · operationId: storefront_getRecentlyViewed · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/storefront/recently-viewed")

    def storefront_getBrowsingHistoryRail(self, body: object) -> object:
        """POST /api/v1/storefront/recommendations/browsing-history · operationId: storefront_getBrowsingHistoryRail · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/storefront/recommendations/browsing-history", body=body)

    def storefront_recordFeedback(self, body: object) -> object:
        """POST /api/v1/storefront/recommendations/feedback · operationId: storefront_recordFeedback · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/storefront/recommendations/feedback", body=body)

    def storefront_getPersonalized(self) -> object:
        """GET /api/v1/storefront/recommendations/personalized · operationId: storefront_getPersonalized · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/storefront/recommendations/personalized")

    def storefront_getTopSellingProducts(self) -> object:
        """GET /api/v1/storefront/top-selling · operationId: storefront_getTopSellingProducts · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/storefront/top-selling")

    def stream_track(self, productId: str, body: object) -> object:
        """POST /api/v1/stream-products/{productId}/playback · operationId: stream_track · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/stream-products/{productId}/playback", path_params={"productId": productId}, body=body)

    def stream_summary(self, productId: str) -> object:
        """GET /api/v1/stream-products/{productId}/playback/summary · operationId: stream_summary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/stream-products/{productId}/playback/summary", path_params={"productId": productId})

    def stream_listSessions(self, productId: str) -> object:
        """GET /api/v1/stream-products/{productId}/sessions · operationId: stream_listSessions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/stream-products/{productId}/sessions", path_params={"productId": productId})

    def stream_createSession(self, productId: str, body: object) -> object:
        """POST /api/v1/stream-products/{productId}/sessions · operationId: stream_createSession · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/stream-products/{productId}/sessions", path_params={"productId": productId}, body=body)

    def subscriptionCommerce_get_boxes(self) -> object:
        """GET /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_get_boxes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscription-commerce/boxes")

    def subscriptionCommerce_post_boxes(self, body: object) -> object:
        """POST /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_post_boxes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscription-commerce/boxes", body=body)

    def subscriptionCommerce_post_usage(self, body: object) -> object:
        """POST /api/v1/subscription-commerce/usage · operationId: subscriptionCommerce_post_usage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscription-commerce/usage", body=body)

    def subscriptionCommerce_get_usage_subscriptionId(self, subscriptionId: str) -> object:
        """GET /api/v1/subscription-commerce/usage/{subscriptionId} · operationId: subscriptionCommerce_get_usage_subscriptionId · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscription-commerce/usage/{subscriptionId}", path_params={"subscriptionId": subscriptionId})

    def subscription_adminListSubscriptions(self) -> object:
        """GET /api/v1/subscriptions/admin/all · operationId: subscription_adminListSubscriptions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscriptions/admin/all")

    def subscription_adminListPlans(self) -> object:
        """GET /api/v1/subscriptions/admin/plans · operationId: subscription_adminListPlans · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscriptions/admin/plans")

    def subscription_adminSubscriptionStats(self) -> object:
        """GET /api/v1/subscriptions/admin/stats · operationId: subscription_adminSubscriptionStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscriptions/admin/stats")

    def subscription_cancelSubscription(self, body: object) -> object:
        """POST /api/v1/subscriptions/cancel · operationId: subscription_cancelSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscriptions/cancel", body=body)

    def subscription_upgradeDowngrade(self, body: object) -> object:
        """POST /api/v1/subscriptions/change-plan · operationId: subscription_upgradeDowngrade · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscriptions/change-plan", body=body)

    def subscription_getMySubscription(self) -> object:
        """GET /api/v1/subscriptions/me · operationId: subscription_getMySubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscriptions/me")

    def subscription_myInvoices(self) -> object:
        """GET /api/v1/subscriptions/me/invoices · operationId: subscription_myInvoices · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/subscriptions/me/invoices")

    def subscription_pauseSubscription(self, body: object) -> object:
        """POST /api/v1/subscriptions/pause · operationId: subscription_pauseSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscriptions/pause", body=body)

    def subscription_listPlans(self) -> object:
        """GET /api/v1/subscriptions/plans · operationId: subscription_listPlans · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/subscriptions/plans")

    def subscription_createPlan(self, body: object) -> object:
        """POST /api/v1/subscriptions/plans · operationId: subscription_createPlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscriptions/plans", body=body)

    def subscription_updatePlan(self, id: str, body: object) -> object:
        """PUT /api/v1/subscriptions/plans/{id} · operationId: subscription_updatePlan · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/subscriptions/plans/{id}", path_params={"id": id}, body=body)

    def subscription_resumeSubscription(self, body: object) -> object:
        """POST /api/v1/subscriptions/resume · operationId: subscription_resumeSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscriptions/resume", body=body)

    def subscription_subscribe(self, body: object) -> object:
        """POST /api/v1/subscriptions/subscribe · operationId: subscription_subscribe · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/subscriptions/subscribe", body=body)

    def superAdminConfiguration_configurationOverview(self) -> object:
        """GET /api/v1/super-admin/configuration · operationId: superAdminConfiguration_configurationOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/super-admin/configuration")

    def superAdminConfiguration_providerOverview(self) -> object:
        """GET /api/v1/super-admin/configuration/auth-providers · operationId: superAdminConfiguration_providerOverview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/super-admin/configuration/auth-providers")

    def superAdminConfiguration_saveProvider(self, provider: str, body: object) -> object:
        """PATCH /api/v1/super-admin/configuration/auth-providers/{provider} · operationId: superAdminConfiguration_saveProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/super-admin/configuration/auth-providers/{provider}", path_params={"provider": provider}, body=body)

    def superAdminConfiguration_setProviderState(self, provider: str, body: object) -> object:
        """PATCH /api/v1/super-admin/configuration/auth-providers/{provider}/state · operationId: superAdminConfiguration_setProviderState · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/super-admin/configuration/auth-providers/{provider}/state", path_params={"provider": provider}, body=body)

    def superAdminConfiguration_validateProvider(self, provider: str, body: object) -> object:
        """POST /api/v1/super-admin/configuration/auth-providers/{provider}/validate · operationId: superAdminConfiguration_validateProvider · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/super-admin/configuration/auth-providers/{provider}/validate", path_params={"provider": provider}, body=body)

    def superAdminConfiguration_updateIntegrationConfig(self, id: str, body: object) -> object:
        """PATCH /api/v1/super-admin/configuration/integrations/{id} · operationId: superAdminConfiguration_updateIntegrationConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/super-admin/configuration/integrations/{id}", path_params={"id": id}, body=body)

    def superAdminConfiguration_storeSecret(self, key: str, body: object) -> object:
        """PUT /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_storeSecret · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/super-admin/configuration/secrets/{key}", path_params={"key": key}, body=body)

    def superAdminConfiguration_updateSecretState(self, key: str, body: object) -> object:
        """PATCH /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_updateSecretState · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/super-admin/configuration/secrets/{key}", path_params={"key": key}, body=body)

    def superAdminConfiguration_retireSecret(self, key: str) -> object:
        """DELETE /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_retireSecret · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/super-admin/configuration/secrets/{key}", path_params={"key": key})

    def superAdminConfiguration_updatePlatformSetting(self, key: str, body: object) -> object:
        """PUT /api/v1/super-admin/configuration/settings/{key} · operationId: superAdminConfiguration_updatePlatformSetting · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/super-admin/configuration/settings/{key}", path_params={"key": key}, body=body)

    def superAdminConfiguration_getPolicy(self) -> object:
        """GET /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/super-admin/payout-policy")

    def superAdminConfiguration_updatePolicy(self, body: object) -> object:
        """PUT /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/super-admin/payout-policy", body=body)

    def superAdminConfiguration_runSweep(self, body: object) -> object:
        """POST /api/v1/super-admin/payout-policy/sweep · operationId: superAdminConfiguration_runSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/super-admin/payout-policy/sweep", body=body)

    def superAdminConfiguration_overview(self) -> object:
        """GET /api/v1/super-admin/tripgic · operationId: superAdminConfiguration_overview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/super-admin/tripgic")

    def superAdminConfiguration_saveCredentials(self, environment: str, body: object) -> object:
        """PUT /api/v1/super-admin/tripgic/credentials/{environment} · operationId: superAdminConfiguration_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/super-admin/tripgic/credentials/{environment}", path_params={"environment": environment}, body=body)

    def superAdminConfiguration_selectEnvironment(self, body: object) -> object:
        """PATCH /api/v1/super-admin/tripgic/environment · operationId: superAdminConfiguration_selectEnvironment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/super-admin/tripgic/environment", body=body)

    def superAdminConfiguration_logs(self) -> object:
        """GET /api/v1/super-admin/tripgic/logs · operationId: superAdminConfiguration_logs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/super-admin/tripgic/logs")

    def superAdminConfiguration_retry(self, logId: str, body: object) -> object:
        """POST /api/v1/super-admin/tripgic/logs/{logId}/retry · operationId: superAdminConfiguration_retry · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/super-admin/tripgic/logs/{logId}/retry", path_params={"logId": logId}, body=body)

    def superAdminConfiguration_monitoring(self) -> object:
        """GET /api/v1/super-admin/tripgic/monitoring · operationId: superAdminConfiguration_monitoring · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/super-admin/tripgic/monitoring")

    def superAdminConfiguration_changeService(self, service: str, body: object) -> object:
        """PATCH /api/v1/super-admin/tripgic/services/{service} · operationId: superAdminConfiguration_changeService · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/super-admin/tripgic/services/{service}", path_params={"service": service}, body=body)

    def superAdminConfiguration_testConnection(self, service: str, body: object) -> object:
        """POST /api/v1/super-admin/tripgic/services/{service}/test · operationId: superAdminConfiguration_testConnection · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/super-admin/tripgic/services/{service}/test", path_params={"service": service}, body=body)

    def supplier_get_me(self) -> object:
        """GET /api/v1/suppliers/me · operationId: supplier_get_me · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/suppliers/me")

    def supplier_put_me(self, body: object) -> object:
        """PUT /api/v1/suppliers/me · operationId: supplier_put_me · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/suppliers/me", body=body)

    def supplier_post_me_documents(self, body: object) -> object:
        """POST /api/v1/suppliers/me/documents · operationId: supplier_post_me_documents · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/suppliers/me/documents", body=body)

    def supplier_get_me_documents_documentId_download(self, documentId: str) -> object:
        """GET /api/v1/suppliers/me/documents/{documentId}/download · operationId: supplier_get_me_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/suppliers/me/documents/{documentId}/download", path_params={"documentId": documentId})

    def supplier_get_me_listings(self) -> object:
        """GET /api/v1/suppliers/me/listings · operationId: supplier_get_me_listings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/suppliers/me/listings")

    def supplier_put_me_listings_id(self, id: str, body: object) -> object:
        """PUT /api/v1/suppliers/me/listings/{id} · operationId: supplier_put_me_listings_id · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/suppliers/me/listings/{id}", path_params={"id": id}, body=body)

    def supplier_post_me_submit(self, body: object) -> object:
        """POST /api/v1/suppliers/me/submit · operationId: supplier_post_me_submit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/suppliers/me/submit", body=body)

    def supplyChain_forecast(self, body: object) -> object:
        """POST /api/v1/supply-chain/forecasts · operationId: supplyChain_forecast · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/supply-chain/forecasts", body=body)

    def supplyChain_optimization(self, body: object) -> object:
        """POST /api/v1/supply-chain/optimization · operationId: supplyChain_optimization · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/supply-chain/optimization", body=body)

    def taxIntelligence_createInvoice(self, body: object) -> object:
        """POST /api/v1/tax/invoices · operationId: taxIntelligence_createInvoice · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/tax/invoices", body=body)

    def taxIntelligence_listRules(self) -> object:
        """GET /api/v1/tax/rules · operationId: taxIntelligence_listRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/tax/rules")

    def taxIntelligence_createRule(self, body: object) -> object:
        """POST /api/v1/tax/rules · operationId: taxIntelligence_createRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/tax/rules", body=body)

    def telegram_completeAccountLink_2(self, body: object) -> object:
        """POST /api/v1/telegram/account/link · operationId: telegram_completeAccountLink_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/account/link", body=body)

    def telegram_analytics_2(self) -> object:
        """GET /api/v1/telegram/admin/analytics · operationId: telegram_analytics_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/telegram/admin/analytics")

    def telegram_getConfig_2(self) -> object:
        """GET /api/v1/telegram/admin/config · operationId: telegram_getConfig_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/telegram/admin/config")

    def telegram_updateConfig_2(self, body: object) -> object:
        """POST /api/v1/telegram/admin/config · operationId: telegram_updateConfig_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/admin/config", body=body)

    def telegram_disconnect_2(self, body: object) -> object:
        """POST /api/v1/telegram/admin/disconnect · operationId: telegram_disconnect_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/admin/disconnect", body=body)

    def telegram_health_2(self) -> object:
        """GET /api/v1/telegram/admin/health · operationId: telegram_health_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/telegram/admin/health")

    def telegram_setWebhook_2(self, body: object) -> object:
        """POST /api/v1/telegram/admin/set-webhook · operationId: telegram_setWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/admin/set-webhook", body=body)

    def telegram_testConnection_2(self, body: object) -> object:
        """POST /api/v1/telegram/admin/test-connection · operationId: telegram_testConnection_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/admin/test-connection", body=body)

    def telegram_usage_2(self) -> object:
        """GET /api/v1/telegram/admin/usage · operationId: telegram_usage_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/telegram/admin/usage")

    def telegram_resumeCheckout_2(self, body: object) -> object:
        """POST /api/v1/telegram/checkout/resume · operationId: telegram_resumeCheckout_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/checkout/resume", body=body)

    def telegram_miniAppSession_2(self, body: object) -> object:
        """POST /api/v1/telegram/mini-app/session · operationId: telegram_miniAppSession_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/mini-app/session", body=body)

    def telegram_vendorTelegramConfig_2(self) -> object:
        """GET /api/v1/telegram/vendor/config · operationId: telegram_vendorTelegramConfig_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/telegram/vendor/config")

    def telegram_webhookEvent_2(self, body: object) -> object:
        """POST /api/v1/telegram/webhook · operationId: telegram_webhookEvent_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/telegram/webhook", body=body)

    def saasTenant_listTenants(self) -> object:
        """GET /api/v1/tenants/tenants · operationId: saasTenant_listTenants · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/tenants/tenants")

    def saasTenant_createTenant(self, body: object) -> object:
        """POST /api/v1/tenants/tenants · operationId: saasTenant_createTenant · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/tenants/tenants", body=body)

    def saasTenant_createSubscription(self, id: str, body: object) -> object:
        """POST /api/v1/tenants/tenants/{id}/subscriptions · operationId: saasTenant_createSubscription · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/tenants/tenants/{id}/subscriptions", path_params={"id": id}, body=body)

    def saasTenant_recordUsage(self, id: str, body: object) -> object:
        """POST /api/v1/tenants/tenants/{id}/usage · operationId: saasTenant_recordUsage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/tenants/tenants/{id}/usage", path_params={"id": id}, body=body)

    def themeStudio_brandingFooter(self) -> object:
        """GET /api/v1/themes/branding-footer · operationId: themeStudio_brandingFooter · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/themes/branding-footer")

    def themeStudio_upsertBrandingFooter(self, body: object) -> object:
        """POST /api/v1/themes/branding-footer · operationId: themeStudio_upsertBrandingFooter · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/themes/branding-footer", body=body)

    def themeStudio_listPackages(self) -> object:
        """GET /api/v1/themes/packages · operationId: themeStudio_listPackages · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/themes/packages")

    def themeStudio_createPackage(self, body: object) -> object:
        """POST /api/v1/themes/packages · operationId: themeStudio_createPackage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/themes/packages", body=body)

    def tripgic_get_services(self) -> object:
        """GET /api/v1/tripgic/services · operationId: tripgic_get_services · public endpoint (no bearer token required)"""
        return self._client.request("GET", "/api/v1/tripgic/services")

    def trustReputation_recordAdjustment(self, body: object) -> object:
        """POST /api/v1/trust-reputation/adjustments · operationId: trustReputation_recordAdjustment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/trust-reputation/adjustments", body=body)

    def trustReputation_logAudit(self, body: object) -> object:
        """POST /api/v1/trust-reputation/audit · operationId: trustReputation_logAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/trust-reputation/audit", body=body)

    def trustReputation_addFactor(self, body: object) -> object:
        """POST /api/v1/trust-reputation/factors · operationId: trustReputation_addFactor · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/trust-reputation/factors", body=body)

    def trustReputation_listScores(self) -> object:
        """GET /api/v1/trust-reputation/scores · operationId: trustReputation_listScores · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/trust-reputation/scores")

    def trustReputation_upsertScore(self, body: object) -> object:
        """POST /api/v1/trust-reputation/scores · operationId: trustReputation_upsertScore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/trust-reputation/scores", body=body)

    def unifiedProduct_getProduct(self, id: str) -> object:
        """GET /api/v1/unified-products/{id} · operationId: unifiedProduct_getProduct · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/unified-products/{id}", path_params={"id": id})

    def unifiedProduct_createAttribute(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/attributes · operationId: unifiedProduct_createAttribute · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/attributes", path_params={"id": id}, body=body)

    def unifiedProduct_createAnimalExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/animal · operationId: unifiedProduct_createAnimalExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/animal", path_params={"id": id}, body=body)

    def unifiedProduct_createBookingExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/booking · operationId: unifiedProduct_createBookingExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/booking", path_params={"id": id}, body=body)

    def unifiedProduct_createCommunityExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/community · operationId: unifiedProduct_createCommunityExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/community", path_params={"id": id}, body=body)

    def unifiedProduct_createCourseExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/course · operationId: unifiedProduct_createCourseExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/course", path_params={"id": id}, body=body)

    def unifiedProduct_createMembershipExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/membership · operationId: unifiedProduct_createMembershipExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/membership", path_params={"id": id}, body=body)

    def unifiedProduct_createServiceExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/service · operationId: unifiedProduct_createServiceExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/service", path_params={"id": id}, body=body)

    def unifiedProduct_createStreamExt(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/extension/stream · operationId: unifiedProduct_createStreamExt · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/extension/stream", path_params={"id": id}, body=body)

    def unifiedProduct_setType(self, id: str, body: object) -> object:
        """PUT /api/v1/unified-products/{id}/type · operationId: unifiedProduct_setType · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/unified-products/{id}/type", path_params={"id": id}, body=body)

    def unifiedProduct_createVariation(self, id: str, body: object) -> object:
        """POST /api/v1/unified-products/{id}/variations · operationId: unifiedProduct_createVariation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/unified-products/{id}/variations", path_params={"id": id}, body=body)

    def user_listUsers(self) -> object:
        """GET /api/v1/users · operationId: user_listUsers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/users")

    def user_getUserById(self, id: str) -> object:
        """GET /api/v1/users/{id} · operationId: user_getUserById · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/users/{id}", path_params={"id": id})

    def user_updateUserRole(self, id: str, body: object) -> object:
        """PUT /api/v1/users/{id}/role · operationId: user_updateUserRole · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/users/{id}/role", path_params={"id": id}, body=body)

    def user_updateUserStatus(self, id: str, body: object) -> object:
        """PUT /api/v1/users/{id}/status · operationId: user_updateUserStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/users/{id}/status", path_params={"id": id}, body=body)

    def user_changePassword(self, body: object) -> object:
        """PUT /api/v1/users/change-password · operationId: user_changePassword · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/users/change-password", body=body)

    def user_getProfile(self) -> object:
        """GET /api/v1/users/profile · operationId: user_getProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/users/profile")

    def user_updateProfile(self, body: object) -> object:
        """PUT /api/v1/users/profile · operationId: user_updateProfile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/users/profile", body=body)

    def vendorPayout_dashboard(self) -> object:
        """GET /api/v1/vendor-payouts/dashboard · operationId: vendorPayout_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/dashboard")

    def vendorPayout_earnings(self) -> object:
        """GET /api/v1/vendor-payouts/earnings · operationId: vendorPayout_earnings · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/earnings")

    def vendorPayout_financeDashboard(self) -> object:
        """GET /api/v1/vendor-payouts/finance · operationId: vendorPayout_financeDashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/finance")

    def vendorPayout_fundingAccounts(self) -> object:
        """GET /api/v1/vendor-payouts/funding · operationId: vendorPayout_fundingAccounts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/funding")

    def vendorPayout_setProviderBalance(self, body: object) -> object:
        """PUT /api/v1/vendor-payouts/funding/balance · operationId: vendorPayout_setProviderBalance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/vendor-payouts/funding/balance", body=body)

    def vendorPayout_completionConfirmation(self, orderId: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/orders/{orderId}/confirm-completion · operationId: vendorPayout_completionConfirmation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/orders/{orderId}/confirm-completion", path_params={"orderId": orderId}, body=body)

    def vendorPayout_deliveryConfirmation(self, orderId: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/orders/{orderId}/confirm-delivery · operationId: vendorPayout_deliveryConfirmation · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/orders/{orderId}/confirm-delivery", path_params={"orderId": orderId}, body=body)

    def vendorPayout_getPolicy(self) -> object:
        """GET /api/v1/vendor-payouts/policy · operationId: vendorPayout_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/policy")

    def vendorPayout_updatePolicy(self, body: object) -> object:
        """PUT /api/v1/vendor-payouts/policy · operationId: vendorPayout_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/vendor-payouts/policy", body=body)

    def vendorPayout_reconcile(self, body: object) -> object:
        """POST /api/v1/vendor-payouts/reconcile · operationId: vendorPayout_reconcile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/reconcile", body=body)

    def vendorPayout_runSweep(self, body: object) -> object:
        """POST /api/v1/vendor-payouts/run-sweep · operationId: vendorPayout_runSweep · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/run-sweep", body=body)

    def vendorPayout_listSettlements(self) -> object:
        """GET /api/v1/vendor-payouts/settlements · operationId: vendorPayout_listSettlements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/settlements")

    def vendorPayout_settlementDetail(self, id: str) -> object:
        """GET /api/v1/vendor-payouts/settlements/{id} · operationId: vendorPayout_settlementDetail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/settlements/{id}", path_params={"id": id})

    def vendorPayout_approve(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/settlements/{id}/approve · operationId: vendorPayout_approve · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/approve", path_params={"id": id}, body=body)

    def vendorPayout_cancel(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/settlements/{id}/cancel · operationId: vendorPayout_cancel · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/cancel", path_params={"id": id}, body=body)

    def vendorPayout_hold(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/settlements/{id}/hold · operationId: vendorPayout_hold · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/hold", path_params={"id": id}, body=body)

    def vendorPayout_settlementLedger(self, id: str) -> object:
        """GET /api/v1/vendor-payouts/settlements/{id}/ledger · operationId: vendorPayout_settlementLedger · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-payouts/settlements/{id}/ledger", path_params={"id": id})

    def vendorPayout_release(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/settlements/{id}/release · operationId: vendorPayout_release · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/release", path_params={"id": id}, body=body)

    def vendorPayout_retry(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/settlements/{id}/retry · operationId: vendorPayout_retry · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/retry", path_params={"id": id}, body=body)

    def vendorPayout_syncFunding(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/settlements/{id}/sync-funding · operationId: vendorPayout_syncFunding · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/sync-funding", path_params={"id": id}, body=body)

    def vendorPayout_payoutWebhook(self, provider: str, body: object) -> object:
        """POST /api/v1/vendor-payouts/webhooks/{provider} · operationId: vendorPayout_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-payouts/webhooks/{provider}", path_params={"provider": provider}, body=body)

    def vendorProduct_list(self) -> object:
        """GET /api/v1/vendor-products · operationId: vendorProduct_list · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products")

    def vendorProduct_save(self, body: object) -> object:
        """POST /api/v1/vendor-products · operationId: vendorProduct_save · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products", body=body)

    def vendorProduct_detail(self, id: str) -> object:
        """GET /api/v1/vendor-products/{id} · operationId: vendorProduct_detail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/{id}", path_params={"id": id})

    def vendorProduct_duplicate(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-products/{id}/duplicate · operationId: vendorProduct_duplicate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/{id}/duplicate", path_params={"id": id}, body=body)

    def vendorProduct_adjustInventory(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-products/{id}/inventory/adjust · operationId: vendorProduct_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/{id}/inventory/adjust", path_params={"id": id}, body=body)

    def vendorProduct_inventoryHistoryHandler(self, id: str) -> object:
        """GET /api/v1/vendor-products/{id}/inventory/history · operationId: vendorProduct_inventoryHistoryHandler · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/{id}/inventory/history", path_params={"id": id})

    def vendorProduct_reorderMedia(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-products/{id}/media/reorder · operationId: vendorProduct_reorderMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/{id}/media/reorder", path_params={"id": id}, body=body)

    def vendorProduct_publish(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-products/{id}/publish · operationId: vendorProduct_publish · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/{id}/publish", path_params={"id": id}, body=body)

    def vendorProduct_publishCheck(self, id: str) -> object:
        """GET /api/v1/vendor-products/{id}/publish-check · operationId: vendorProduct_publishCheck · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/{id}/publish-check", path_params={"id": id})

    def vendorProduct_aiAssist(self, body: object) -> object:
        """POST /api/v1/vendor-products/ai/assist · operationId: vendorProduct_aiAssist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/ai/assist", body=body)

    def vendorProduct_analytics(self) -> object:
        """GET /api/v1/vendor-products/analytics/overview · operationId: vendorProduct_analytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/analytics/overview")

    def vendorProduct_barcodeLookup(self, code: str) -> object:
        """GET /api/v1/vendor-products/barcode/{code} · operationId: vendorProduct_barcodeLookup · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/barcode/{code}", path_params={"code": code})

    def vendorProduct_bulk(self, body: object) -> object:
        """POST /api/v1/vendor-products/bulk · operationId: vendorProduct_bulk · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/bulk", body=body)

    def vendorProduct_mediaCapabilities(self) -> object:
        """GET /api/v1/vendor-products/capabilities · operationId: vendorProduct_mediaCapabilities · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/capabilities")

    def vendorProduct_categoryAttributes(self, categoryId: str) -> object:
        """GET /api/v1/vendor-products/categories/{categoryId}/attributes · operationId: vendorProduct_categoryAttributes · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/categories/{categoryId}/attributes", path_params={"categoryId": categoryId})

    def vendorProduct_categories(self) -> object:
        """GET /api/v1/vendor-products/categories/tree · operationId: vendorProduct_categories · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/categories/tree")

    def vendorProduct_listDrafts(self) -> object:
        """GET /api/v1/vendor-products/drafts · operationId: vendorProduct_listDrafts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/drafts")

    def vendorProduct_saveDraft(self, body: object) -> object:
        """POST /api/v1/vendor-products/drafts · operationId: vendorProduct_saveDraft · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/drafts", body=body)

    def vendorProduct_getDraft(self, id: str) -> object:
        """GET /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_getDraft · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/drafts/{id}", path_params={"id": id})

    def vendorProduct_deleteDraft(self, id: str) -> object:
        """DELETE /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_deleteDraft · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/vendor-products/drafts/{id}", path_params={"id": id})

    def vendorProduct_exportProducts(self, body: object) -> object:
        """POST /api/v1/vendor-products/export · operationId: vendorProduct_exportProducts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/export", body=body)

    def vendorProduct_startImport(self, body: object) -> object:
        """POST /api/v1/vendor-products/import · operationId: vendorProduct_startImport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/import", body=body)

    def vendorProduct_listJobs(self) -> object:
        """GET /api/v1/vendor-products/import/jobs · operationId: vendorProduct_listJobs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/import/jobs")

    def vendorProduct_getJob(self, jobId: str) -> object:
        """GET /api/v1/vendor-products/import/jobs/{jobId} · operationId: vendorProduct_getJob · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/import/jobs/{jobId}", path_params={"jobId": jobId})

    def vendorProduct_confirmImport(self, jobId: str, body: object) -> object:
        """POST /api/v1/vendor-products/import/jobs/{jobId}/confirm · operationId: vendorProduct_confirmImport · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/import/jobs/{jobId}/confirm", path_params={"jobId": jobId}, body=body)

    def vendorProduct_importTemplate(self) -> object:
        """GET /api/v1/vendor-products/import/template · operationId: vendorProduct_importTemplate · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/import/template")

    def vendorProduct_limits(self) -> object:
        """GET /api/v1/vendor-products/limits · operationId: vendorProduct_limits · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/limits")

    def vendorProduct_mediaLibrary(self) -> object:
        """GET /api/v1/vendor-products/media · operationId: vendorProduct_mediaLibrary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/media")

    def vendorProduct_updateMedia(self, mediaId: str, body: object) -> object:
        """PATCH /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_updateMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/vendor-products/media/{mediaId}", path_params={"mediaId": mediaId}, body=body)

    def vendorProduct_deleteMedia(self, mediaId: str) -> object:
        """DELETE /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/vendor-products/media/{mediaId}", path_params={"mediaId": mediaId})

    def vendorProduct_cropImage(self, body: object) -> object:
        """POST /api/v1/vendor-products/media/crop-image · operationId: vendorProduct_cropImage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/media/crop-image", body=body)

    def vendorProduct_removeBg(self, body: object) -> object:
        """POST /api/v1/vendor-products/media/remove-background · operationId: vendorProduct_removeBg · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/media/remove-background", body=body)

    def vendorProduct_uploadFile(self, body: object) -> object:
        """POST /api/v1/vendor-products/media/upload-file · operationId: vendorProduct_uploadFile · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/media/upload-file", body=body)

    def vendorProduct_uploadImage(self, body: object) -> object:
        """POST /api/v1/vendor-products/media/upload-image · operationId: vendorProduct_uploadImage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/media/upload-image", body=body)

    def vendorProduct_listPromotions(self) -> object:
        """GET /api/v1/vendor-products/promotions · operationId: vendorProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/promotions")

    def vendorProduct_createPromotion(self, body: object) -> object:
        """POST /api/v1/vendor-products/promotions · operationId: vendorProduct_createPromotion · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/promotions", body=body)

    def vendorProduct_reviews(self) -> object:
        """GET /api/v1/vendor-products/reviews · operationId: vendorProduct_reviews · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/reviews")

    def vendorProduct_replyReview(self, reviewId: str, body: object) -> object:
        """POST /api/v1/vendor-products/reviews/{reviewId}/reply · operationId: vendorProduct_replyReview · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/reviews/{reviewId}/reply", path_params={"reviewId": reviewId}, body=body)

    def vendorProduct_seoSuggest(self, body: object) -> object:
        """POST /api/v1/vendor-products/seo/suggest · operationId: vendorProduct_seoSuggest · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/seo/suggest", body=body)

    def vendorProduct_stats(self) -> object:
        """GET /api/v1/vendor-products/stats · operationId: vendorProduct_stats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/stats")

    def vendorProduct_startSync(self, body: object) -> object:
        """POST /api/v1/vendor-products/sync · operationId: vendorProduct_startSync · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/sync", body=body)

    def vendorProduct_variationCombinations(self, body: object) -> object:
        """POST /api/v1/vendor-products/variations/combinations · operationId: vendorProduct_variationCombinations · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/variations/combinations", body=body)

    def vendorProduct_listWarehouses(self) -> object:
        """GET /api/v1/vendor-products/warehouses · operationId: vendorProduct_listWarehouses · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/warehouses")

    def vendorProduct_createWarehouse(self, body: object) -> object:
        """POST /api/v1/vendor-products/warehouses · operationId: vendorProduct_createWarehouse · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/warehouses", body=body)

    def vendorProduct_warehouseStock(self) -> object:
        """GET /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_warehouseStock · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/warehouses/stock")

    def vendorProduct_upsertWarehouseStock(self, body: object) -> object:
        """POST /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_upsertWarehouseStock · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/warehouses/stock", body=body)

    def vendorProduct_listTransfers(self) -> object:
        """GET /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_listTransfers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-products/warehouses/transfers")

    def vendorProduct_createTransfer(self, body: object) -> object:
        """POST /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_createTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/warehouses/transfers", body=body)

    def vendorProduct_completeTransfer(self, transferId: str, body: object) -> object:
        """POST /api/v1/vendor-products/warehouses/transfers/{transferId}/complete · operationId: vendorProduct_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-products/warehouses/transfers/{transferId}/complete", path_params={"transferId": transferId}, body=body)

    def vendorSettlement_listAccounts(self) -> object:
        """GET /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_listAccounts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/accounts")

    def vendorSettlement_upsertAccount(self, body: object) -> object:
        """POST /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_upsertAccount · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/accounts", body=body)

    def vendorSettlement_listPendingAccounts(self) -> object:
        """GET /api/v1/vendor-settlements/accounts/pending · operationId: vendorSettlement_listPendingAccounts · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/accounts/pending")

    def vendorSettlement_listAudit(self) -> object:
        """GET /api/v1/vendor-settlements/audit · operationId: vendorSettlement_listAudit · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/audit")

    def vendorSettlement_listBatches(self) -> object:
        """GET /api/v1/vendor-settlements/batches · operationId: vendorSettlement_listBatches · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/batches")

    def vendorSettlement_createBatch(self, body: object) -> object:
        """POST /api/v1/vendor-settlements/batches · operationId: vendorSettlement_createBatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/batches", body=body)

    def vendorSettlement_submitBatch(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/batches/{id}/submit · operationId: vendorSettlement_submitBatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/batches/{id}/submit", path_params={"id": id}, body=body)

    def vendorSettlement_runDailyJob(self, body: object) -> object:
        """POST /api/v1/vendor-settlements/daily-job · operationId: vendorSettlement_runDailyJob · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/daily-job", body=body)

    def vendorSettlement_dashboard(self) -> object:
        """GET /api/v1/vendor-settlements/dashboard · operationId: vendorSettlement_dashboard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/dashboard")

    def vendorSettlement_listFunds(self) -> object:
        """GET /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_listFunds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/funds-checks")

    def vendorSettlement_recordFunds(self, body: object) -> object:
        """POST /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_recordFunds · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/funds-checks", body=body)

    def vendorSettlement_listRules(self) -> object:
        """GET /api/v1/vendor-settlements/rules · operationId: vendorSettlement_listRules · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/rules")

    def vendorSettlement_upsertRule(self, body: object) -> object:
        """POST /api/v1/vendor-settlements/rules · operationId: vendorSettlement_upsertRule · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/rules", body=body)

    def vendorSettlement_listSettlements(self) -> object:
        """GET /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_listSettlements · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/settlements")

    def vendorSettlement_createSettlement(self, body: object) -> object:
        """POST /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_createSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/settlements", body=body)

    def vendorSettlement_approveSettlement(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/settlements/{id}/approve · operationId: vendorSettlement_approveSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/approve", path_params={"id": id}, body=body)

    def vendorSettlement_checkEligibility(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/settlements/{id}/eligibility · operationId: vendorSettlement_checkEligibility · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/eligibility", path_params={"id": id}, body=body)

    def vendorSettlement_holdSettlement(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/settlements/{id}/hold · operationId: vendorSettlement_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/hold", path_params={"id": id}, body=body)

    def vendorSettlement_releaseSettlement(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/settlements/{id}/release · operationId: vendorSettlement_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/release", path_params={"id": id}, body=body)

    def vendorSettlement_createTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/settlements/{id}/transfer · operationId: vendorSettlement_createTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/transfer", path_params={"id": id}, body=body)

    def vendorSettlement_listTransfers(self) -> object:
        """GET /api/v1/vendor-settlements/transfers · operationId: vendorSettlement_listTransfers · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-settlements/transfers")

    def vendorSettlement_completeTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/transfers/{id}/complete · operationId: vendorSettlement_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/transfers/{id}/complete", path_params={"id": id}, body=body)

    def vendorSettlement_failTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/transfers/{id}/fail · operationId: vendorSettlement_failTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/transfers/{id}/fail", path_params={"id": id}, body=body)

    def vendorSettlement_submitTransfer(self, id: str, body: object) -> object:
        """POST /api/v1/vendor-settlements/transfers/{id}/submit · operationId: vendorSettlement_submitTransfer · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-settlements/transfers/{id}/submit", path_params={"id": id}, body=body)

    def vendorSla_getMySlaScore(self) -> object:
        """GET /api/v1/vendor-sla/me · operationId: vendorSla_getMySlaScore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-sla/me")

    def vendorSla_updateMySlaConfig(self, body: object) -> object:
        """PUT /api/v1/vendor-sla/me/config · operationId: vendorSla_updateMySlaConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/vendor-sla/me/config", body=body)

    def vendorSla_getVendorSlaScore(self, vendorId: str) -> object:
        """GET /api/v1/vendor-sla/vendors/{vendorId} · operationId: vendorSla_getVendorSlaScore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-sla/vendors/{vendorId}", path_params={"vendorId": vendorId})

    def vendorSuccess_benchmark(self) -> object:
        """GET /api/v1/vendor-success/benchmark · operationId: vendorSuccess_benchmark · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-success/benchmark")

    def vendorSuccess_coach(self) -> object:
        """GET /api/v1/vendor-success/coach · operationId: vendorSuccess_coach · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-success/coach")

    def vendorSuccess_healthScore(self) -> object:
        """GET /api/v1/vendor-success/health-score · operationId: vendorSuccess_healthScore · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-success/health-score")

    def vendorSuccess_performance(self) -> object:
        """GET /api/v1/vendor-success/performance · operationId: vendorSuccess_performance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor-success/performance")

    def vendorSuccess_record(self, body: object) -> object:
        """POST /api/v1/vendor-success/performance · operationId: vendorSuccess_record · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor-success/performance", body=body)

    def vendorDelivery_resolveException(self, exceptionId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/exceptions/{exceptionId}/resolve · operationId: vendorDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/exceptions/{exceptionId}/resolve", path_params={"exceptionId": exceptionId}, body=body)

    def vendorDelivery_listFulfilments(self) -> object:
        """GET /api/v1/vendor/delivery/orders · operationId: vendorDelivery_listFulfilments · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/orders")

    def vendorDelivery_acceptOrder(self, groupId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/orders/{groupId}/accept · operationId: vendorDelivery_acceptOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/accept", path_params={"groupId": groupId}, body=body)

    def vendorDelivery_dispatch(self, groupId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/orders/{groupId}/dispatch · operationId: vendorDelivery_dispatch · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/dispatch", path_params={"groupId": groupId}, body=body)

    def vendorDelivery_markPrepared(self, groupId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/orders/{groupId}/prepared · operationId: vendorDelivery_markPrepared · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/prepared", path_params={"groupId": groupId}, body=body)

    def vendorDelivery_markReady(self, groupId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/orders/{groupId}/ready · operationId: vendorDelivery_markReady · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/ready", path_params={"groupId": groupId}, body=body)

    def vendorDelivery_rejectOrder(self, groupId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/orders/{groupId}/reject · operationId: vendorDelivery_rejectOrder · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/reject", path_params={"groupId": groupId}, body=body)

    def vendorDelivery_orderTracking(self, orderId: str) -> object:
        """GET /api/v1/vendor/delivery/orders/{orderId}/tracking · operationId: vendorDelivery_orderTracking · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/orders/{orderId}/tracking", path_params={"orderId": orderId})

    def vendorDelivery_performance(self) -> object:
        """GET /api/v1/vendor/delivery/performance · operationId: vendorDelivery_performance · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/performance")

    def vendorDelivery_listReturns(self) -> object:
        """GET /api/v1/vendor/delivery/returns · operationId: vendorDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/returns")

    def vendorDelivery_arrangeReturn(self, returnId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/returns/{returnId}/arrange · operationId: vendorDelivery_arrangeReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/returns/{returnId}/arrange", path_params={"returnId": returnId}, body=body)

    def vendorDelivery_inspectReturn(self, returnId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/returns/{returnId}/inspect · operationId: vendorDelivery_inspectReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/returns/{returnId}/inspect", path_params={"returnId": returnId}, body=body)

    def vendorDelivery_receiveReturn(self, returnId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/returns/{returnId}/receive · operationId: vendorDelivery_receiveReturn · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/returns/{returnId}/receive", path_params={"returnId": returnId}, body=body)

    def vendorDelivery_shipmentDetail(self, shipmentId: str) -> object:
        """GET /api/v1/vendor/delivery/shipments/{shipmentId} · operationId: vendorDelivery_shipmentDetail · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/shipments/{shipmentId}", path_params={"shipmentId": shipmentId})

    def vendorDelivery_cancelShipment(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/shipments/{shipmentId}/cancel · operationId: vendorDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/cancel", path_params={"shipmentId": shipmentId}, body=body)

    def vendorDelivery_raiseException(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/shipments/{shipmentId}/exceptions · operationId: vendorDelivery_raiseException · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/exceptions", path_params={"shipmentId": shipmentId}, body=body)

    def vendorDelivery_label(self, shipmentId: str) -> object:
        """GET /api/v1/vendor/delivery/shipments/{shipmentId}/label · operationId: vendorDelivery_label · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/shipments/{shipmentId}/label", path_params={"shipmentId": shipmentId})

    def vendorDelivery_recordWaybill(self, shipmentId: str, body: object) -> object:
        """POST /api/v1/vendor/delivery/shipments/{shipmentId}/waybill · operationId: vendorDelivery_recordWaybill · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/waybill", path_params={"shipmentId": shipmentId}, body=body)

    def vendorDelivery_trackByNumber(self, trackingNumber: str) -> object:
        """GET /api/v1/vendor/delivery/track/{trackingNumber} · operationId: vendorDelivery_trackByNumber · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/vendor/delivery/track/{trackingNumber}", path_params={"trackingNumber": trackingNumber})

    def visitorIntelligence_analyticsSummary(self) -> object:
        """GET /api/v1/visitor-intelligence/analytics · operationId: visitorIntelligence_analyticsSummary · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/analytics")

    def visitorIntelligence_getConfig(self) -> object:
        """GET /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_getConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/config")

    def visitorIntelligence_updateConfig(self, body: object) -> object:
        """PUT /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_updateConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PUT", "/api/v1/visitor-intelligence/config", body=body)

    def visitorIntelligence_liveMap(self) -> object:
        """GET /api/v1/visitor-intelligence/map · operationId: visitorIntelligence_liveMap · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/map")

    def visitorIntelligence_online(self) -> object:
        """GET /api/v1/visitor-intelligence/online · operationId: visitorIntelligence_online · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/online")

    def visitorIntelligence_realtimeStream(self) -> object:
        """GET /api/v1/visitor-intelligence/realtime/stream · operationId: visitorIntelligence_realtimeStream · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/realtime/stream")

    def visitorIntelligence_reports(self) -> object:
        """GET /api/v1/visitor-intelligence/reports · operationId: visitorIntelligence_reports · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/reports")

    def visitorIntelligence_endSession(self, body: object) -> object:
        """POST /api/v1/visitor-intelligence/session/end · operationId: visitorIntelligence_endSession · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/visitor-intelligence/session/end", body=body)

    def visitorIntelligence_track(self, body: object) -> object:
        """POST /api/v1/visitor-intelligence/track · operationId: visitorIntelligence_track · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/visitor-intelligence/track", body=body)

    def visitorIntelligence_trafficSources(self) -> object:
        """GET /api/v1/visitor-intelligence/traffic-sources · operationId: visitorIntelligence_trafficSources · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/visitor-intelligence/traffic-sources")

    def voiceCall_listMyCalls(self) -> object:
        """GET /api/v1/voice/calls · operationId: voiceCall_listMyCalls · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/voice/calls")

    def voiceCall_initiateCall(self, body: object) -> object:
        """POST /api/v1/voice/calls · operationId: voiceCall_initiateCall · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls", body=body)

    def voiceCall_getCall(self, id: str) -> object:
        """GET /api/v1/voice/calls/{id} · operationId: voiceCall_getCall · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/voice/calls/{id}", path_params={"id": id})

    def voiceCall_acceptCall(self, id: str, body: object) -> object:
        """POST /api/v1/voice/calls/{id}/accept · operationId: voiceCall_acceptCall · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls/{id}/accept", path_params={"id": id}, body=body)

    def voiceCall_relaySignal_2(self, id: str, body: object) -> object:
        """POST /api/v1/voice/calls/{id}/answer · operationId: voiceCall_relaySignal_2 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls/{id}/answer", path_params={"id": id}, body=body)

    def voiceCall_endCall(self, id: str, body: object) -> object:
        """POST /api/v1/voice/calls/{id}/end · operationId: voiceCall_endCall · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls/{id}/end", path_params={"id": id}, body=body)

    def voiceCall_relaySignal_3(self, id: str, body: object) -> object:
        """POST /api/v1/voice/calls/{id}/ice · operationId: voiceCall_relaySignal_3 · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls/{id}/ice", path_params={"id": id}, body=body)

    def voiceCall_relaySignal(self, id: str, body: object) -> object:
        """POST /api/v1/voice/calls/{id}/offer · operationId: voiceCall_relaySignal · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls/{id}/offer", path_params={"id": id}, body=body)

    def voiceCall_rejectCall(self, id: str, body: object) -> object:
        """POST /api/v1/voice/calls/{id}/reject · operationId: voiceCall_rejectCall · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/voice/calls/{id}/reject", path_params={"id": id}, body=body)

    def wallet_getMyWallet(self) -> object:
        """GET /api/v1/wallet · operationId: wallet_getMyWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wallet")

    def wallet_getUserWallet(self, userId: str) -> object:
        """GET /api/v1/wallet/{userId} · operationId: wallet_getUserWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wallet/{userId}", path_params={"userId": userId})

    def wallet_freezeWallet(self, userId: str, body: object) -> object:
        """POST /api/v1/wallet/{userId}/freeze · operationId: wallet_freezeWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wallet/{userId}/freeze", path_params={"userId": userId}, body=body)

    def wallet_reconcileUserWallet(self, userId: str) -> object:
        """GET /api/v1/wallet/{userId}/reconcile · operationId: wallet_reconcileUserWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wallet/{userId}/reconcile", path_params={"userId": userId})

    def wallet_unfreezeWallet(self, userId: str, body: object) -> object:
        """POST /api/v1/wallet/{userId}/unfreeze · operationId: wallet_unfreezeWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wallet/{userId}/unfreeze", path_params={"userId": userId}, body=body)

    def wallet_fundMyWallet(self, body: object) -> object:
        """POST /api/v1/wallet/fund · operationId: wallet_fundMyWallet · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wallet/fund", body=body)

    def wallet_redeemGiftCard(self, body: object) -> object:
        """POST /api/v1/wallet/redeem-gift-card · operationId: wallet_redeemGiftCard · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wallet/redeem-gift-card", body=body)

    def wallet_getWalletStats(self) -> object:
        """GET /api/v1/wallet/stats · operationId: wallet_getWalletStats · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wallet/stats")

    def wallet_getTransactions(self) -> object:
        """GET /api/v1/wallet/transactions · operationId: wallet_getTransactions · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wallet/transactions")

    def wallet_withdraw(self, body: object) -> object:
        """POST /api/v1/wallet/withdraw · operationId: wallet_withdraw · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wallet/withdraw", body=body)

    def deliveryWebhook_receiveWebhook(self, providerCode: str, body: object) -> object:
        """POST /api/v1/webhooks/delivery/{providerCode} · operationId: deliveryWebhook_receiveWebhook · public endpoint (no bearer token required)"""
        return self._client.request("POST", "/api/v1/webhooks/delivery/{providerCode}", path_params={"providerCode": providerCode}, body=body)

    def whatsApp_analytics(self) -> object:
        """GET /api/v1/whatsapp/admin/analytics · operationId: whatsApp_analytics · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/whatsapp/admin/analytics")

    def whatsApp_getConfig(self) -> object:
        """GET /api/v1/whatsapp/admin/config · operationId: whatsApp_getConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/whatsapp/admin/config")

    def whatsApp_updateConfig(self, body: object) -> object:
        """POST /api/v1/whatsapp/admin/config · operationId: whatsApp_updateConfig · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/whatsapp/admin/config", body=body)

    def whatsApp_health(self) -> object:
        """GET /api/v1/whatsapp/admin/health · operationId: whatsApp_health · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/whatsapp/admin/health")

    def whatsApp_usage(self) -> object:
        """GET /api/v1/whatsapp/admin/usage · operationId: whatsApp_usage · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/whatsapp/admin/usage")

    def whatsApp_resumeCheckout(self, body: object) -> object:
        """POST /api/v1/whatsapp/checkout/resume · operationId: whatsApp_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/whatsapp/checkout/resume", body=body)

    def whatsApp_webhookVerify(self) -> object:
        """GET /api/v1/whatsapp/webhook · operationId: whatsApp_webhookVerify · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/whatsapp/webhook")

    def whatsApp_webhookEvent(self, body: object) -> object:
        """POST /api/v1/whatsapp/webhook · operationId: whatsApp_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/whatsapp/webhook", body=body)

    def wishlist_getMyWishlist(self) -> object:
        """GET /api/v1/wishlist · operationId: wishlist_getMyWishlist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wishlist")

    def wishlist_addToWishlist(self, body: object) -> object:
        """POST /api/v1/wishlist · operationId: wishlist_addToWishlist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wishlist", body=body)

    def wishlist_removeFromWishlist(self, productId: str) -> object:
        """DELETE /api/v1/wishlist/{productId} · operationId: wishlist_removeFromWishlist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/wishlist/{productId}", path_params={"productId": productId})

    def wishlist_isInWishlist(self, productId: str) -> object:
        """GET /api/v1/wishlist/{productId}/status · operationId: wishlist_isInWishlist · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wishlist/{productId}/status", path_params={"productId": productId})

    def wishlist_upsertAlert(self, body: object) -> object:
        """POST /api/v1/wishlist/alerts · operationId: wishlist_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wishlist/alerts", body=body)

    def wishlist_getAlertStatus(self, productId: str) -> object:
        """GET /api/v1/wishlist/alerts/{productId} · operationId: wishlist_getAlertStatus · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wishlist/alerts/{productId}", path_params={"productId": productId})

    def wishlist_disableAlert(self, productId: str) -> object:
        """DELETE /api/v1/wishlist/alerts/{productId} · operationId: wishlist_disableAlert · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/wishlist/alerts/{productId}", path_params={"productId": productId})

    def wishlist_moveItem(self, body: object) -> object:
        """POST /api/v1/wishlist/items/move · operationId: wishlist_moveItem · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wishlist/items/move", body=body)

    def wishlist_createList(self, body: object) -> object:
        """POST /api/v1/wishlist/lists · operationId: wishlist_createList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wishlist/lists", body=body)

    def wishlist_renameList(self, listId: str, body: object) -> object:
        """PATCH /api/v1/wishlist/lists/{listId} · operationId: wishlist_renameList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("PATCH", "/api/v1/wishlist/lists/{listId}", path_params={"listId": listId}, body=body)

    def wishlist_deleteList(self, listId: str) -> object:
        """DELETE /api/v1/wishlist/lists/{listId} · operationId: wishlist_deleteList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("DELETE", "/api/v1/wishlist/lists/{listId}", path_params={"listId": listId})

    def wishlist_shareList(self, listId: str, body: object) -> object:
        """POST /api/v1/wishlist/lists/{listId}/share · operationId: wishlist_shareList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/wishlist/lists/{listId}/share", path_params={"listId": listId}, body=body)

    def wishlist_myLists(self) -> object:
        """GET /api/v1/wishlist/lists/mine · operationId: wishlist_myLists · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wishlist/lists/mine")

    def wishlist_priceDrops(self) -> object:
        """GET /api/v1/wishlist/price-drops · operationId: wishlist_priceDrops · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wishlist/price-drops")

    def wishlist_getSharedList(self, token: str) -> object:
        """GET /api/v1/wishlist/shared/{token} · operationId: wishlist_getSharedList · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/wishlist/shared/{token}", path_params={"token": token})

    def workflow_list(self) -> object:
        """GET /api/v1/workflows · operationId: workflow_list · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/workflows")

    def workflow_create(self, body: object) -> object:
        """POST /api/v1/workflows · operationId: workflow_create · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("POST", "/api/v1/workflows", body=body)

    def workflow_runs(self) -> object:
        """GET /api/v1/workflows/runs · operationId: workflow_runs · requires bearer JWT (tenant scoping server-side via RLS)"""
        return self._client.request("GET", "/api/v1/workflows/runs")
