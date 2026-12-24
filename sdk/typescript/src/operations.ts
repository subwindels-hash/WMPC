// GENERATED FILE — DO NOT EDIT BY HAND.
// Regenerate with:   npm --prefix backend run sdk:generate
// Verify in CI with: npm --prefix backend run sdk:check
// 
// Derived from backend/docs/windels-platform.openapi.yaml (itself derived
// from the Express router tree). One method per REST operation, named from
// its operationId. Operations whose OpenAPI shapes are untyped
// (x-schema-derived: false) accept/return untyped values.

import { WmpcClient } from './runtime.js';

export class WmpcOperations {
  constructor(private readonly client: WmpcClient) {}

  /** GET /api/v1/ab-tests · operationId: abTest_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async abTest_get_(): Promise<unknown> {
    return this.client.request('/api/v1/ab-tests', { method: 'GET' });
  }

  /** POST /api/v1/ab-tests · operationId: abTest_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async abTest_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ab-tests', { method: 'POST', body });
  }

  /** GET /api/v1/ab-tests/{id} · operationId: abTest_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async abTest_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ab-tests/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/ab-tests/{id} · operationId: abTest_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async abTest_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ab-tests/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/ab-tests/{id} · operationId: abTest_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async abTest_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ab-tests/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/accessibility-compliance · operationId: accessibilityCompliance_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityCompliance_get_(): Promise<unknown> {
    return this.client.request('/api/v1/accessibility-compliance', { method: 'GET' });
  }

  /** POST /api/v1/accessibility-compliance · operationId: accessibilityCompliance_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityCompliance_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/accessibility-compliance', { method: 'POST', body });
  }

  /** GET /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityCompliance_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/accessibility-compliance/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityCompliance_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/accessibility-compliance/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityCompliance_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/accessibility-compliance/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/accessibility/audits · operationId: accessibilityFramework_listAudits · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityFramework_listAudits(): Promise<unknown> {
    return this.client.request('/api/v1/accessibility/audits', { method: 'GET' });
  }

  /** POST /api/v1/accessibility/audits · operationId: accessibilityFramework_createAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async accessibilityFramework_createAudit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/accessibility/audits', { method: 'POST', body });
  }

  /** GET /api/v1/account-security/me · operationId: accountSecurity_myIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_myIdentity(): Promise<unknown> {
    return this.client.request('/api/v1/account-security/me', { method: 'GET' });
  }

  /** GET /api/v1/account-security/payout-destinations · operationId: accountSecurity_myDestinationChanges · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_myDestinationChanges(): Promise<unknown> {
    return this.client.request('/api/v1/account-security/payout-destinations', { method: 'GET' });
  }

  /** GET /api/v1/account-security/payout-destinations/{changeUid} · operationId: accountSecurity_myDestinationChange · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_myDestinationChange(changeUid: string): Promise<unknown> {
    return this.client.request('/api/v1/account-security/payout-destinations/{changeUid}', { method: 'GET', pathParams: { changeUid } });
  }

  /** POST /api/v1/account-security/payout-destinations/{changeUid}/verify-identity · operationId: accountSecurity_verifyDestinationIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_verifyDestinationIdentity(changeUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/payout-destinations/{changeUid}/verify-identity', { method: 'POST', pathParams: { changeUid }, body });
  }

  /** POST /api/v1/account-security/payout-destinations/{changeUid}/verify-ownership · operationId: accountSecurity_verifyDestinationOwnership · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_verifyDestinationOwnership(changeUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/payout-destinations/{changeUid}/verify-ownership', { method: 'POST', pathParams: { changeUid }, body });
  }

  /** GET /api/v1/account-security/pin · operationId: accountSecurity_myPinStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_myPinStatus(): Promise<unknown> {
    return this.client.request('/api/v1/account-security/pin', { method: 'GET' });
  }

  /** POST /api/v1/account-security/pin/reveal · operationId: accountSecurity_revealMyPin · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_revealMyPin(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/pin/reveal', { method: 'POST', body });
  }

  /** POST /api/v1/account-security/pin/verify · operationId: accountSecurity_verifyMyPin · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_verifyMyPin(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/pin/verify', { method: 'POST', body });
  }

  /** GET /api/v1/account-security/previous-payout-account · operationId: accountSecurity_myPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_myPreviousPayoutAccount(): Promise<unknown> {
    return this.client.request('/api/v1/account-security/previous-payout-account', { method: 'GET' });
  }

  /** POST /api/v1/account-security/previous-payout-account/verify · operationId: accountSecurity_verifyMyPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_verifyMyPreviousPayoutAccount(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/previous-payout-account/verify', { method: 'POST', body });
  }

  /** GET /api/v1/account-security/status · operationId: accountSecurity_mySecurityStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_mySecurityStatus(): Promise<unknown> {
    return this.client.request('/api/v1/account-security/status', { method: 'GET' });
  }

  /** POST /api/v1/account-security/step-up · operationId: accountSecurity_issueStepUp · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_issueStepUp(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/step-up', { method: 'POST', body });
  }

  /** POST /api/v1/account-security/username · operationId: accountSecurity_changeMyUsername · requires bearer JWT (tenant scoping server-side via RLS) */
  async accountSecurity_changeMyUsername(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/account-security/username', { method: 'POST', body });
  }

  /** GET /api/v1/admin-products · operationId: adminProduct_list · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_list(): Promise<unknown> {
    return this.client.request('/api/v1/admin-products', { method: 'GET' });
  }

  /** GET /api/v1/admin-products/{id} · operationId: adminProduct_detail · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_detail(id: string): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/admin-products/{id} · operationId: adminProduct_saveProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_saveProduct(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/admin-products/{id}/moderate · operationId: adminProduct_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_moderate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/{id}/moderate', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin-products/{id}/replace-demo-vendor · operationId: adminProduct_replaceDemoVendor · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_replaceDemoVendor(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/{id}/replace-demo-vendor', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin-products/categories/{categoryId}/attributes · operationId: adminProduct_listAttributes · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_listAttributes(categoryId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/categories/{categoryId}/attributes', { method: 'GET', pathParams: { categoryId } });
  }

  /** POST /api/v1/admin-products/categories/attributes · operationId: adminProduct_upsertAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_upsertAttribute(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/categories/attributes', { method: 'POST', body });
  }

  /** DELETE /api/v1/admin-products/categories/attributes/{id} · operationId: adminProduct_deleteAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_deleteAttribute(id: string): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/categories/attributes/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/admin-products/limits · operationId: adminProduct_getLimits · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_getLimits(): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/limits', { method: 'GET' });
  }

  /** PUT /api/v1/admin-products/limits · operationId: adminProduct_updateLimits · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_updateLimits(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/limits', { method: 'PUT', body });
  }

  /** GET /api/v1/admin-products/promotions · operationId: adminProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_listPromotions(): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/promotions', { method: 'GET' });
  }

  /** POST /api/v1/admin-products/promotions/{requestId}/decide · operationId: adminProduct_decidePromotion · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_decidePromotion(requestId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/promotions/{requestId}/decide', { method: 'POST', pathParams: { requestId }, body });
  }

  /** GET /api/v1/admin-products/stats · operationId: adminProduct_stats · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_stats(): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/stats', { method: 'GET' });
  }

  /** GET /api/v1/admin-products/vendors/{vendorId}/history · operationId: adminProduct_vendorHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminProduct_vendorHistory(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin-products/vendors/{vendorId}/history', { method: 'GET', pathParams: { vendorId } });
  }

  /** GET /api/v1/admin/accounts · operationId: admin_listAdmins · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_listAdmins(): Promise<unknown> {
    return this.client.request('/api/v1/admin/accounts', { method: 'GET' });
  }

  /** POST /api/v1/admin/accounts · operationId: admin_createAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_createAdmin(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/accounts', { method: 'POST', body });
  }

  /** GET /api/v1/admin/api-usage · operationId: admin_getApiUsage · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getApiUsage(): Promise<unknown> {
    return this.client.request('/api/v1/admin/api-usage', { method: 'GET' });
  }

  /** GET /api/v1/admin/auctions · operationId: auctionAdmin_adminListAuctions · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminListAuctions(): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions', { method: 'GET' });
  }

  /** POST /api/v1/admin/auctions/{id}/cancel · operationId: auctionAdmin_adminCancelAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminCancelAuction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin/auctions/{id}/dispute · operationId: auctionAdmin_adminFlagDispute · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminFlagDispute(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions/{id}/dispute', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin/auctions/{id}/resolve · operationId: auctionAdmin_adminResolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminResolveDispute(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/auctions/config · operationId: auctionAdmin_adminGetConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminGetConfig(): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions/config', { method: 'GET' });
  }

  /** PATCH /api/v1/admin/auctions/config · operationId: auctionAdmin_adminUpdateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminUpdateConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions/config', { method: 'PATCH', body });
  }

  /** POST /api/v1/admin/auctions/lifecycle/run · operationId: auctionAdmin_adminRunLifecycle · requires bearer JWT (tenant scoping server-side via RLS) */
  async auctionAdmin_adminRunLifecycle(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/auctions/lifecycle/run', { method: 'POST', body });
  }

  /** GET /api/v1/admin/audit-log · operationId: admin_getAuditLog · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getAuditLog(): Promise<unknown> {
    return this.client.request('/api/v1/admin/audit-log', { method: 'GET' });
  }

  /** GET /api/v1/admin/audit-log/export.csv · operationId: admin_exportAuditLogCsv · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_exportAuditLogCsv(): Promise<unknown> {
    return this.client.request('/api/v1/admin/audit-log/export.csv', { method: 'GET' });
  }

  /** GET /api/v1/admin/auto-delete · operationId: admin_getAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getAutoDeleteSetting(): Promise<unknown> {
    return this.client.request('/api/v1/admin/auto-delete', { method: 'GET' });
  }

  /** PUT /api/v1/admin/auto-delete · operationId: admin_setAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_setAutoDeleteSetting(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/auto-delete', { method: 'PUT', body });
  }

  /** GET /api/v1/admin/automotive/config · operationId: automotiveAdmin_get_config · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_get_config(): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/config', { method: 'GET' });
  }

  /** PATCH /api/v1/admin/automotive/config · operationId: automotiveAdmin_patch_config · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_patch_config(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/config', { method: 'PATCH', body });
  }

  /** POST /api/v1/admin/automotive/documents/{id}/review · operationId: automotiveAdmin_post_documents_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_post_documents_id_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/documents/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/automotive/orders · operationId: automotiveAdmin_get_orders · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_get_orders(): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/orders', { method: 'GET' });
  }

  /** POST /api/v1/admin/automotive/orders/{id}/resolve · operationId: automotiveAdmin_post_orders_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_post_orders_id_resolve(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/orders/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/automotive/overview · operationId: automotiveAdmin_get_overview · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_get_overview(): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/overview', { method: 'GET' });
  }

  /** POST /api/v1/admin/automotive/reports/{id}/resolve · operationId: automotiveAdmin_post_reports_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_post_reports_id_resolve(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/reports/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin/automotive/reviews/{id}/moderate · operationId: automotiveAdmin_post_reviews_id_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_post_reviews_id_moderate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/reviews/{id}/moderate', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin/automotive/sellers/{id}/review · operationId: automotiveAdmin_post_sellers_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_post_sellers_id_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/sellers/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin/automotive/vehicles/{id}/moderate · operationId: automotiveAdmin_post_vehicles_id_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotiveAdmin_post_vehicles_id_moderate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/automotive/vehicles/{id}/moderate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/delivery/audit · operationId: adminDelivery_auditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_auditTrail(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/audit', { method: 'GET' });
  }

  /** GET /api/v1/admin/delivery/billing · operationId: adminDelivery_listBilling · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listBilling(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/billing', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/billing/{billingId}/reconcile · operationId: adminDelivery_reconcileBilling · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_reconcileBilling(billingId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/billing/{billingId}/reconcile', { method: 'POST', pathParams: { billingId }, body });
  }

  /** POST /api/v1/admin/delivery/billing/invoices · operationId: adminDelivery_recordInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_recordInvoice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/billing/invoices', { method: 'POST', body });
  }

  /** GET /api/v1/admin/delivery/dashboard · operationId: adminDelivery_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/dashboard', { method: 'GET' });
  }

  /** GET /api/v1/admin/delivery/exceptions · operationId: adminDelivery_listShipments_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listShipments_2(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/exceptions', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/exceptions/{exceptionId}/resolve · operationId: adminDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_resolveException(exceptionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/exceptions/{exceptionId}/resolve', { method: 'POST', pathParams: { exceptionId }, body });
  }

  /** GET /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_listPickupLocations · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listPickupLocations(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/pickup-locations', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_createPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_createPickupLocation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/pickup-locations', { method: 'POST', body });
  }

  /** POST /api/v1/admin/delivery/pickup-locations/{locationId}/suspend · operationId: adminDelivery_suspendPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_suspendPickupLocation(locationId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/pickup-locations/{locationId}/suspend', { method: 'POST', pathParams: { locationId }, body });
  }

  /** POST /api/v1/admin/delivery/pickup-locations/{locationId}/verify · operationId: adminDelivery_verifyPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_verifyPickupLocation(locationId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/pickup-locations/{locationId}/verify', { method: 'POST', pathParams: { locationId }, body });
  }

  /** GET /api/v1/admin/delivery/policy · operationId: adminDelivery_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_getPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/policy', { method: 'GET' });
  }

  /** PATCH /api/v1/admin/delivery/policy · operationId: adminDelivery_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_updatePolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/policy', { method: 'PATCH', body });
  }

  /** GET /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listRules(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/pricing-rules', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_upsertRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_upsertRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/pricing-rules', { method: 'POST', body });
  }

  /** GET /api/v1/admin/delivery/providers · operationId: adminDelivery_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listProviders(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/providers', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/providers · operationId: adminDelivery_createProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_createProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/providers', { method: 'POST', body });
  }

  /** PATCH /api/v1/admin/delivery/providers/{providerId} · operationId: adminDelivery_updateProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_updateProvider(providerId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/providers/{providerId}', { method: 'PATCH', pathParams: { providerId }, body });
  }

  /** GET /api/v1/admin/delivery/providers/{providerId}/readiness · operationId: adminDelivery_providerReadiness · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_providerReadiness(providerId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/providers/{providerId}/readiness', { method: 'GET', pathParams: { providerId } });
  }

  /** GET /api/v1/admin/delivery/returns · operationId: adminDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listReturns(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/returns', { method: 'GET' });
  }

  /** GET /api/v1/admin/delivery/shipments · operationId: adminDelivery_listShipments · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listShipments(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/shipments', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/shipments/{shipmentId}/cancel · operationId: adminDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_cancelShipment(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/shipments/{shipmentId}/cancel', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** POST /api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup · operationId: adminDelivery_markReadyForPickup · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_markReadyForPickup(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** POST /api/v1/admin/delivery/shipments/{shipmentId}/sync · operationId: adminDelivery_syncShipment · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_syncShipment(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/shipments/{shipmentId}/sync', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** POST /api/v1/admin/delivery/sweeps/deadlines · operationId: adminDelivery_sweepDeadlines · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_sweepDeadlines(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/sweeps/deadlines', { method: 'POST', body });
  }

  /** POST /api/v1/admin/delivery/sweeps/uncollected · operationId: adminDelivery_sweepUncollected · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_sweepUncollected(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/sweeps/uncollected', { method: 'POST', body });
  }

  /** GET /api/v1/admin/delivery/webhooks/health · operationId: adminDelivery_webhookHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_webhookHealth(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/webhooks/health', { method: 'GET' });
  }

  /** GET /api/v1/admin/delivery/zones · operationId: adminDelivery_listZones · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_listZones(): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/zones', { method: 'GET' });
  }

  /** POST /api/v1/admin/delivery/zones · operationId: adminDelivery_upsertZone · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminDelivery_upsertZone(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/delivery/zones', { method: 'POST', body });
  }

  /** GET /api/v1/admin/email-templates · operationId: admin_getEmailTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getEmailTemplates(): Promise<unknown> {
    return this.client.request('/api/v1/admin/email-templates', { method: 'GET' });
  }

  /** PUT /api/v1/admin/email-templates/{name} · operationId: admin_upsertEmailTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_upsertEmailTemplate(name: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/email-templates/{name}', { method: 'PUT', pathParams: { name }, body });
  }

  /** GET /api/v1/admin/features · operationId: platformFeatureControl_listFeatures · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_listFeatures(): Promise<unknown> {
    return this.client.request('/api/v1/admin/features', { method: 'GET' });
  }

  /** GET /api/v1/admin/features/{key} · operationId: platformFeatureControl_getFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_getFeature(key: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}', { method: 'GET', pathParams: { key } });
  }

  /** GET /api/v1/admin/features/{key}/audit · operationId: platformFeatureControl_featureAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_featureAudit(key: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/audit', { method: 'GET', pathParams: { key } });
  }

  /** POST /api/v1/admin/features/{key}/beta · operationId: platformFeatureControl_betaFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_betaFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/beta', { method: 'POST', pathParams: { key }, body });
  }

  /** POST /api/v1/admin/features/{key}/disable · operationId: platformFeatureControl_disableFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_disableFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/disable', { method: 'POST', pathParams: { key }, body });
  }

  /** POST /api/v1/admin/features/{key}/enable · operationId: platformFeatureControl_enableFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_enableFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/enable', { method: 'POST', pathParams: { key }, body });
  }

  /** POST /api/v1/admin/features/{key}/maintenance · operationId: platformFeatureControl_maintenanceFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_maintenanceFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/maintenance', { method: 'POST', pathParams: { key }, body });
  }

  /** POST /api/v1/admin/features/{key}/restore · operationId: platformFeatureControl_restoreFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_restoreFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/restore', { method: 'POST', pathParams: { key }, body });
  }

  /** POST /api/v1/admin/features/{key}/schedule · operationId: platformFeatureControl_scheduleFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_scheduleFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/schedule', { method: 'POST', pathParams: { key }, body });
  }

  /** POST /api/v1/admin/features/{key}/suspend · operationId: platformFeatureControl_suspendFeature · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_suspendFeature(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/{key}/suspend', { method: 'POST', pathParams: { key }, body });
  }

  /** GET /api/v1/admin/features/audit · operationId: platformFeatureControl_globalAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_globalAudit(): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/audit', { method: 'GET' });
  }

  /** POST /api/v1/admin/features/ops/registry/sync · operationId: platformFeatureControl_syncRegistry · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_syncRegistry(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/ops/registry/sync', { method: 'POST', body });
  }

  /** POST /api/v1/admin/features/ops/scheduler/run · operationId: platformFeatureControl_runScheduler · requires bearer JWT (tenant scoping server-side via RLS) */
  async platformFeatureControl_runScheduler(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/features/ops/scheduler/run', { method: 'POST', body });
  }

  /** GET /api/v1/admin/financial-overview · operationId: admin_getFinancialOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getFinancialOverview(): Promise<unknown> {
    return this.client.request('/api/v1/admin/financial-overview', { method: 'GET' });
  }

  /** GET /api/v1/admin/flights/adapters · operationId: adminFlight_supplierAdapterCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_supplierAdapterCatalogue(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/adapters', { method: 'GET' });
  }

  /** GET /api/v1/admin/flights/bookings · operationId: adminFlight_listBookings · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_listBookings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/bookings', { method: 'GET' });
  }

  /** GET /api/v1/admin/flights/bookings/{bookingRef} · operationId: adminFlight_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_getBooking(bookingRef: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/bookings/{bookingRef}', { method: 'GET', pathParams: { bookingRef } });
  }

  /** POST /api/v1/admin/flights/bookings/{bookingRef}/retry · operationId: adminFlight_retryFulfilment · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_retryFulfilment(bookingRef: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/bookings/{bookingRef}/retry', { method: 'POST', pathParams: { bookingRef }, body });
  }

  /** POST /api/v1/admin/flights/bookings/{bookingRef}/tickets · operationId: adminFlight_recordTickets · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_recordTickets(bookingRef: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/bookings/{bookingRef}/tickets', { method: 'POST', pathParams: { bookingRef }, body });
  }

  /** GET /api/v1/admin/flights/dashboard · operationId: adminFlight_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/dashboard', { method: 'GET' });
  }

  /** GET /api/v1/admin/flights/markup-rules · operationId: adminFlight_listMarkupRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_listMarkupRules(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/markup-rules', { method: 'GET' });
  }

  /** POST /api/v1/admin/flights/markup-rules · operationId: adminFlight_createMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_createMarkupRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/markup-rules', { method: 'POST', body });
  }

  /** PATCH /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_updateMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_updateMarkupRule(ruleId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/markup-rules/{ruleId}', { method: 'PATCH', pathParams: { ruleId }, body });
  }

  /** DELETE /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_deleteMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_deleteMarkupRule(ruleId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/markup-rules/{ruleId}', { method: 'DELETE', pathParams: { ruleId } });
  }

  /** POST /api/v1/admin/flights/payments/reconcile · operationId: adminFlight_reconcilePendingPayments · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_reconcilePendingPayments(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/payments/reconcile', { method: 'POST', body });
  }

  /** GET /api/v1/admin/flights/reports/failures · operationId: adminFlight_failureReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_failureReport(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/reports/failures', { method: 'GET' });
  }

  /** GET /api/v1/admin/flights/reports/revenue · operationId: adminFlight_revenueReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_revenueReport(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/reports/revenue', { method: 'GET' });
  }

  /** GET /api/v1/admin/flights/requests · operationId: adminFlight_listRefundRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_listRefundRequests(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/requests', { method: 'GET' });
  }

  /** POST /api/v1/admin/flights/requests/{requestId}/complete-refund · operationId: adminFlight_completeRefund · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_completeRefund(requestId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/requests/{requestId}/complete-refund', { method: 'POST', pathParams: { requestId }, body });
  }

  /** POST /api/v1/admin/flights/requests/{requestId}/decision · operationId: adminFlight_decideRefund · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_decideRefund(requestId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/requests/{requestId}/decision', { method: 'POST', pathParams: { requestId }, body });
  }

  /** GET /api/v1/admin/flights/suppliers · operationId: adminFlight_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_listSuppliers(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/suppliers', { method: 'GET' });
  }

  /** PATCH /api/v1/admin/flights/suppliers/{code} · operationId: adminFlight_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_updateSupplier(code: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/suppliers/{code}', { method: 'PATCH', pathParams: { code }, body });
  }

  /** PUT /api/v1/admin/flights/suppliers/{code}/credentials · operationId: adminFlight_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_saveCredentials(code: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/suppliers/{code}/credentials', { method: 'PUT', pathParams: { code }, body });
  }

  /** POST /api/v1/admin/flights/suppliers/{code}/test · operationId: adminFlight_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_testConnection(code: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/suppliers/{code}/test', { method: 'POST', pathParams: { code }, body });
  }

  /** POST /api/v1/admin/flights/suppliers/{code}/verify · operationId: adminFlight_probeCoverage · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_probeCoverage(code: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/suppliers/{code}/verify', { method: 'POST', pathParams: { code }, body });
  }

  /** GET /api/v1/admin/flights/transactions · operationId: adminFlight_listSupplierTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_listSupplierTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/transactions', { method: 'GET' });
  }

  /** POST /api/v1/admin/flights/transactions/{transactionId}/reconcile · operationId: adminFlight_reconcileTransaction · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminFlight_reconcileTransaction(transactionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/flights/transactions/{transactionId}/reconcile', { method: 'POST', pathParams: { transactionId }, body });
  }

  /** GET /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_get_country_agents · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_get_country_agents(country: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/agents', { method: 'GET', pathParams: { country } });
  }

  /** POST /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_post_country_agents · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_post_country_agents(country: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/agents', { method: 'POST', pathParams: { country }, body });
  }

  /** GET /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_get_country_grants · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_get_country_grants(country: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/grants', { method: 'GET', pathParams: { country } });
  }

  /** PUT /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_put_country_grants · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_put_country_grants(country: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/grants', { method: 'PUT', pathParams: { country }, body });
  }

  /** GET /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_get_country_rates · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_get_country_rates(country: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/rates', { method: 'GET', pathParams: { country } });
  }

  /** POST /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_post_country_rates · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_post_country_rates(country: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/rates', { method: 'POST', pathParams: { country }, body });
  }

  /** POST /api/v1/admin/global-logistics/{country}/rates/{id}/deactivate · operationId: globalLogistics_post_country_rates_id_deactivate · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalLogistics_post_country_rates_id_deactivate(country: string, id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/global-logistics/{country}/rates/{id}/deactivate', { method: 'POST', pathParams: { country, id }, body });
  }

  /** GET /api/v1/admin/google-ads · operationId: admin_getGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getGoogleAdsSettings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads', { method: 'GET' });
  }

  /** PUT /api/v1/admin/google-ads · operationId: admin_updateGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_updateGoogleAdsSettings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads', { method: 'PUT', body });
  }

  /** GET /api/v1/admin/google-ads/events · operationId: admin_googleAdsEventBreakdown · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_googleAdsEventBreakdown(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads/events', { method: 'GET' });
  }

  /** DELETE /api/v1/admin/google-ads/oauth · operationId: admin_disconnectGoogleAds · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_disconnectGoogleAds(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads/oauth', { method: 'DELETE' });
  }

  /** GET /api/v1/admin/google-ads/oauth/callback · operationId: admin_googleAdsOAuthCallback · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_googleAdsOAuthCallback(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads/oauth/callback', { method: 'GET' });
  }

  /** POST /api/v1/admin/google-ads/oauth/start · operationId: admin_startGoogleAdsOAuth · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_startGoogleAdsOAuth(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads/oauth/start', { method: 'POST', body });
  }

  /** GET /api/v1/admin/google-ads/report · operationId: admin_googleAdsReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_googleAdsReport(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads/report', { method: 'GET' });
  }

  /** POST /api/v1/admin/google-ads/verify · operationId: admin_verifyGoogleAds · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_verifyGoogleAds(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-ads/verify', { method: 'POST', body });
  }

  /** GET /api/v1/admin/google-analytics · operationId: admin_getGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getGoogleAnalyticsSettings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-analytics', { method: 'GET' });
  }

  /** PUT /api/v1/admin/google-analytics · operationId: admin_updateGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_updateGoogleAnalyticsSettings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-analytics', { method: 'PUT', body });
  }

  /** PUT /api/v1/admin/google-analytics/credentials · operationId: admin_saveGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_saveGoogleAnalyticsCredentials(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-analytics/credentials', { method: 'PUT', body });
  }

  /** DELETE /api/v1/admin/google-analytics/credentials · operationId: admin_removeGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_removeGoogleAnalyticsCredentials(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-analytics/credentials', { method: 'DELETE' });
  }

  /** GET /api/v1/admin/google-analytics/report · operationId: admin_getGoogleAnalyticsReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getGoogleAnalyticsReport(): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-analytics/report', { method: 'GET' });
  }

  /** POST /api/v1/admin/google-analytics/test · operationId: admin_testGoogleAnalyticsConnection · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_testGoogleAnalyticsConnection(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/google-analytics/test', { method: 'POST', body });
  }

  /** GET /api/v1/admin/homepage-builder · operationId: homepageBuilder_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_get_(): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder', { method: 'GET' });
  }

  /** PUT /api/v1/admin/homepage-builder/admin-access · operationId: homepageBuilder_put_admin_access · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_put_admin_access(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/admin-access', { method: 'PUT', body });
  }

  /** GET /api/v1/admin/homepage-builder/audit · operationId: homepageBuilder_get_audit · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_get_audit(): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/audit', { method: 'GET' });
  }

  /** PUT /api/v1/admin/homepage-builder/draft · operationId: homepageBuilder_put_draft · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_put_draft(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/draft', { method: 'PUT', body });
  }

  /** POST /api/v1/admin/homepage-builder/media · operationId: homepageBuilder_post_media · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_media(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/media', { method: 'POST', body });
  }

  /** GET /api/v1/admin/homepage-builder/options · operationId: homepageBuilder_get_options · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_get_options(): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/options', { method: 'GET' });
  }

  /** POST /api/v1/admin/homepage-builder/preview · operationId: homepageBuilder_post_preview · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_preview(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/preview', { method: 'POST', body });
  }

  /** POST /api/v1/admin/homepage-builder/publish · operationId: homepageBuilder_post_publish · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_publish(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/publish', { method: 'POST', body });
  }

  /** POST /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_post_schedule · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_schedule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/schedule', { method: 'POST', body });
  }

  /** DELETE /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_delete_schedule · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_delete_schedule(): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/schedule', { method: 'DELETE' });
  }

  /** GET /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_get_templates · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_get_templates(): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/templates', { method: 'GET' });
  }

  /** POST /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_post_templates · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_templates(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/templates', { method: 'POST', body });
  }

  /** DELETE /api/v1/admin/homepage-builder/templates/{id} · operationId: homepageBuilder_delete_templates_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_delete_templates_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/templates/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/admin/homepage-builder/unpublish · operationId: homepageBuilder_post_unpublish · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_unpublish(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/unpublish', { method: 'POST', body });
  }

  /** GET /api/v1/admin/homepage-builder/versions · operationId: homepageBuilder_get_versions · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_get_versions(): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/versions', { method: 'GET' });
  }

  /** POST /api/v1/admin/homepage-builder/versions/{id}/restore · operationId: homepageBuilder_post_versions_id_restore · requires bearer JWT (tenant scoping server-side via RLS) */
  async homepageBuilder_post_versions_id_restore(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/homepage-builder/versions/{id}/restore', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/knowledge/history · operationId: adminKnowledge_get_history · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_history(): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/history', { method: 'GET' });
  }

  /** GET /api/v1/admin/knowledge/ledger · operationId: adminKnowledge_get_ledger · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_ledger(): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/ledger', { method: 'GET' });
  }

  /** GET /api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history · operationId: adminKnowledge_get_ledger_entityType_entityId_history · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_ledger_entityType_entityId_history(entityType: string, entityId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history', { method: 'GET', pathParams: { entityType, entityId } });
  }

  /** GET /api/v1/admin/knowledge/query-insights · operationId: adminKnowledge_get_query_insights · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_query_insights(): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/query-insights', { method: 'GET' });
  }

  /** POST /api/v1/admin/knowledge/query-insights/synonym · operationId: adminKnowledge_post_query_insights_synonym · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_post_query_insights_synonym(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/query-insights/synonym', { method: 'POST', body });
  }

  /** POST /api/v1/admin/knowledge/rebuild · operationId: adminKnowledge_post_rebuild · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_post_rebuild(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/rebuild', { method: 'POST', body });
  }

  /** GET /api/v1/admin/knowledge/records · operationId: adminKnowledge_get_records · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_records(): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/records', { method: 'GET' });
  }

  /** GET /api/v1/admin/knowledge/records/{entityType}/{entityId} · operationId: adminKnowledge_get_records_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_records_entityType_entityId(entityType: string, entityId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/records/{entityType}/{entityId}', { method: 'GET', pathParams: { entityType, entityId } });
  }

  /** POST /api/v1/admin/knowledge/retry-failed · operationId: adminKnowledge_post_retry_failed · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_post_retry_failed(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/retry-failed', { method: 'POST', body });
  }

  /** GET /api/v1/admin/knowledge/semantic-search · operationId: adminKnowledge_get_semantic_search · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_semantic_search(): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/semantic-search', { method: 'GET' });
  }

  /** GET /api/v1/admin/knowledge/status · operationId: adminKnowledge_get_status · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_get_status(): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/status', { method: 'GET' });
  }

  /** POST /api/v1/admin/knowledge/sync/entity · operationId: adminKnowledge_post_sync_entity · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_post_sync_entity(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/sync/entity', { method: 'POST', body });
  }

  /** POST /api/v1/admin/knowledge/sync/type · operationId: adminKnowledge_post_sync_type · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminKnowledge_post_sync_type(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/knowledge/sync/type', { method: 'POST', body });
  }

  /** GET /api/v1/admin/launch-readiness · operationId: admin_getLaunchReadiness · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getLaunchReadiness(): Promise<unknown> {
    return this.client.request('/api/v1/admin/launch-readiness', { method: 'GET' });
  }

  /** GET /api/v1/admin/meta-pixel · operationId: admin_getMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getMetaPixelSettings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/meta-pixel', { method: 'GET' });
  }

  /** PUT /api/v1/admin/meta-pixel · operationId: admin_updateMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_updateMetaPixelSettings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/meta-pixel', { method: 'PUT', body });
  }

  /** GET /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_get_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_get_catalog(): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/catalog', { method: 'GET' });
  }

  /** POST /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_post_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_post_catalog(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/catalog', { method: 'POST', body });
  }

  /** PATCH /api/v1/admin/mobility/catalog/{id} · operationId: mobilityAdmin_patch_catalog_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_patch_catalog_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/catalog/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_get_commissions · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_get_commissions(): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/commissions', { method: 'GET' });
  }

  /** POST /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_post_commissions · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_post_commissions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/commissions', { method: 'POST', body });
  }

  /** GET /api/v1/admin/mobility/listings · operationId: mobilityAdmin_get_listings · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_get_listings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/listings', { method: 'GET' });
  }

  /** POST /api/v1/admin/mobility/listings/{id}/feature · operationId: mobilityAdmin_post_listings_id_feature · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_post_listings_id_feature(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/listings/{id}/feature', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/admin/mobility/listings/{id}/review · operationId: mobilityAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobilityAdmin_post_listings_id_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/mobility/listings/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/moderation · operationId: admin_moderationQueueHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_moderationQueueHandler(): Promise<unknown> {
    return this.client.request('/api/v1/admin/moderation', { method: 'GET' });
  }

  /** PUT /api/v1/admin/moderation/messages/{messageId} · operationId: admin_adminModerateMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_adminModerateMessage(messageId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/moderation/messages/{messageId}', { method: 'PUT', pathParams: { messageId }, body });
  }

  /** PUT /api/v1/admin/moderation/reviews/{reviewId} · operationId: admin_adminModerateReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_adminModerateReview(reviewId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/moderation/reviews/{reviewId}', { method: 'PUT', pathParams: { reviewId }, body });
  }

  /** GET /api/v1/admin/operations-overview · operationId: admin_getOperationsOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getOperationsOverview(): Promise<unknown> {
    return this.client.request('/api/v1/admin/operations-overview', { method: 'GET' });
  }

  /** GET /api/v1/admin/permissions · operationId: admin_getPermissionMatrix · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getPermissionMatrix(): Promise<unknown> {
    return this.client.request('/api/v1/admin/permissions', { method: 'GET' });
  }

  /** GET /api/v1/admin/queue-status · operationId: admin_getQueueStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getQueueStatus(): Promise<unknown> {
    return this.client.request('/api/v1/admin/queue-status', { method: 'GET' });
  }

  /** GET /api/v1/admin/queues/{queue}/dead-letter · operationId: admin_getDeadLetterJobs · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getDeadLetterJobs(queue: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/queues/{queue}/dead-letter', { method: 'GET', pathParams: { queue } });
  }

  /** POST /api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay · operationId: admin_replayDeadLetterJob · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_replayDeadLetterJob(queue: string, jobId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay', { method: 'POST', pathParams: { queue, jobId }, body });
  }

  /** GET /api/v1/admin/reports/financial-summary.csv · operationId: admin_exportFinancialSummaryCsv · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_exportFinancialSummaryCsv(): Promise<unknown> {
    return this.client.request('/api/v1/admin/reports/financial-summary.csv', { method: 'GET' });
  }

  /** GET /api/v1/admin/reports/payouts · operationId: admin_getPayoutSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getPayoutSummary(): Promise<unknown> {
    return this.client.request('/api/v1/admin/reports/payouts', { method: 'GET' });
  }

  /** GET /api/v1/admin/reports/retention · operationId: admin_getRetentionCohorts · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getRetentionCohorts(): Promise<unknown> {
    return this.client.request('/api/v1/admin/reports/retention', { method: 'GET' });
  }

  /** GET /api/v1/admin/reports/revenue · operationId: admin_getRevenueSeries · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getRevenueSeries(): Promise<unknown> {
    return this.client.request('/api/v1/admin/reports/revenue', { method: 'GET' });
  }

  /** GET /api/v1/admin/reports/tax · operationId: admin_getTaxSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getTaxSummary(): Promise<unknown> {
    return this.client.request('/api/v1/admin/reports/tax', { method: 'GET' });
  }

  /** GET /api/v1/admin/retail/audit-movements · operationId: adminRetail_platformAuditMovements · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_platformAuditMovements(): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/audit-movements', { method: 'GET' });
  }

  /** GET /api/v1/admin/retail/demo-batches · operationId: adminRetail_listDemos · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_listDemos(): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/demo-batches', { method: 'GET' });
  }

  /** POST /api/v1/admin/retail/demo/purge · operationId: adminRetail_purgeDemo · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_purgeDemo(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/demo/purge', { method: 'POST', body });
  }

  /** GET /api/v1/admin/retail/overview · operationId: adminRetail_platformOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_platformOverview(): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/overview', { method: 'GET' });
  }

  /** POST /api/v1/admin/retail/reconcile · operationId: adminRetail_runReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_runReconciliation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/reconcile', { method: 'POST', body });
  }

  /** GET /api/v1/admin/retail/refunds · operationId: adminRetail_platformRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_platformRefunds(): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/refunds', { method: 'GET' });
  }

  /** GET /api/v1/admin/retail/terminals · operationId: adminRetail_platformTerminals · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_platformTerminals(): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/terminals', { method: 'GET' });
  }

  /** POST /api/v1/admin/retail/terminals/{id}/status · operationId: adminRetail_suspendTerminal · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_suspendTerminal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/terminals/{id}/status', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/retail/transactions · operationId: adminRetail_platformTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async adminRetail_platformTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/admin/retail/transactions', { method: 'GET' });
  }

  /** GET /api/v1/admin/settings · operationId: admin_getSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getSettings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/settings', { method: 'GET' });
  }

  /** PUT /api/v1/admin/settings/{key} · operationId: admin_upsertSetting · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_upsertSetting(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/settings/{key}', { method: 'PUT', pathParams: { key }, body });
  }

  /** GET /api/v1/admin/stats · operationId: admin_getPlatformStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getPlatformStats(): Promise<unknown> {
    return this.client.request('/api/v1/admin/stats', { method: 'GET' });
  }

  /** GET /api/v1/admin/suppliers · operationId: supplierAdmin_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_get_(): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers', { method: 'GET' });
  }

  /** GET /api/v1/admin/suppliers/{id} · operationId: supplierAdmin_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/admin/suppliers/{id}/status · operationId: supplierAdmin_post_id_status · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_post_id_status(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers/{id}/status', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/suppliers/documents/{documentId}/download · operationId: supplierAdmin_get_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_get_documents_documentId_download(documentId: string): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers/documents/{documentId}/download', { method: 'GET', pathParams: { documentId } });
  }

  /** POST /api/v1/admin/suppliers/documents/{documentId}/review · operationId: supplierAdmin_post_documents_documentId_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_post_documents_documentId_review(documentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers/documents/{documentId}/review', { method: 'POST', pathParams: { documentId }, body });
  }

  /** POST /api/v1/admin/suppliers/listings/{id}/review · operationId: supplierAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_post_listings_id_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers/listings/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/admin/suppliers/listings/pending · operationId: supplierAdmin_get_listings_pending · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplierAdmin_get_listings_pending(): Promise<unknown> {
    return this.client.request('/api/v1/admin/suppliers/listings/pending', { method: 'GET' });
  }

  /** POST /api/v1/admin/sweep/abandoned-carts · operationId: admin_sweepAbandonedCarts · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_sweepAbandonedCarts(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/sweep/abandoned-carts', { method: 'POST', body });
  }

  /** POST /api/v1/admin/sweep/out-of-stock · operationId: admin_sweepOutOfStock · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_sweepOutOfStock(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/sweep/out-of-stock', { method: 'POST', body });
  }

  /** GET /api/v1/admin/system-health · operationId: admin_getSystemHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getSystemHealth(): Promise<unknown> {
    return this.client.request('/api/v1/admin/system-health', { method: 'GET' });
  }

  /** GET /api/v1/admin/tiktok-pixel · operationId: admin_getTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getTikTokPixelSettings(): Promise<unknown> {
    return this.client.request('/api/v1/admin/tiktok-pixel', { method: 'GET' });
  }

  /** PUT /api/v1/admin/tiktok-pixel · operationId: admin_updateTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_updateTikTokPixelSettings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/admin/tiktok-pixel', { method: 'PUT', body });
  }

  /** GET /api/v1/admin/tiktok-pixel/diagnostics · operationId: admin_getTikTokPixelDiagnostics · requires bearer JWT (tenant scoping server-side via RLS) */
  async admin_getTikTokPixelDiagnostics(): Promise<unknown> {
    return this.client.request('/api/v1/admin/tiktok-pixel/diagnostics', { method: 'GET' });
  }

  /** GET /api/v1/adrs · operationId: adr_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async adr_get_(): Promise<unknown> {
    return this.client.request('/api/v1/adrs', { method: 'GET' });
  }

  /** POST /api/v1/adrs · operationId: adr_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async adr_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/adrs', { method: 'POST', body });
  }

  /** GET /api/v1/adrs/{id} · operationId: adr_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async adr_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/adrs/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/adrs/{id} · operationId: adr_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async adr_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/adrs/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/adrs/{id} · operationId: adr_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async adr_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/adrs/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/adrs/search · operationId: adr_get_search · requires bearer JWT (tenant scoping server-side via RLS) */
  async adr_get_search(): Promise<unknown> {
    return this.client.request('/api/v1/adrs/search', { method: 'GET' });
  }

  /** PUT /api/v1/affiliate/admin/accounts/{affiliateId}/status · operationId: affiliate_updateAffiliateAccountStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_updateAffiliateAccountStatus(affiliateId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/accounts/{affiliateId}/status', { method: 'PUT', pathParams: { affiliateId }, body });
  }

  /** PUT /api/v1/affiliate/admin/policy · operationId: affiliate_updateAffiliatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_updateAffiliatePolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/policy', { method: 'PUT', body });
  }

  /** PUT /api/v1/affiliate/admin/products/{productId}/review · operationId: affiliate_reviewAffiliateProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_reviewAffiliateProduct(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/products/{productId}/review', { method: 'PUT', pathParams: { productId }, body });
  }

  /** GET /api/v1/affiliate/admin/referrals · operationId: affiliate_adminListReferrals · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_adminListReferrals(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/referrals', { method: 'GET' });
  }

  /** POST /api/v1/affiliate/admin/referrals/{id}/approve · operationId: affiliate_adminApproveReferral · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_adminApproveReferral(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/referrals/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/affiliate/admin/referrals/{id}/reject · operationId: affiliate_adminRejectReferral · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_adminRejectReferral(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/referrals/{id}/reject', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/affiliate/admin/settings · operationId: affiliate_getAffiliateAdminSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_getAffiliateAdminSettings(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/admin/settings', { method: 'GET' });
  }

  /** GET /api/v1/affiliate/eligible-products · operationId: affiliate_eligibleProducts · public endpoint (no bearer token required) */
  async affiliate_eligibleProducts(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/eligible-products', { method: 'GET' });
  }

  /** POST /api/v1/affiliate/links · operationId: affiliate_generateLink · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_generateLink(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/links', { method: 'POST', body });
  }

  /** GET /api/v1/affiliate/my-links · operationId: affiliate_myLinks · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_myLinks(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/my-links', { method: 'GET' });
  }

  /** GET /api/v1/affiliate/my-payouts · operationId: affiliate_myPayouts · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_myPayouts(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/my-payouts', { method: 'GET' });
  }

  /** GET /api/v1/affiliate/my-program · operationId: affiliate_getMyProgram · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_getMyProgram(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/my-program', { method: 'GET' });
  }

  /** GET /api/v1/affiliate/my-referrals · operationId: affiliate_myReferrals · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_myReferrals(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/my-referrals', { method: 'GET' });
  }

  /** POST /api/v1/affiliate/payouts · operationId: affiliate_requestPayout · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_requestPayout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/payouts', { method: 'POST', body });
  }

  /** GET /api/v1/affiliate/programs · operationId: affiliate_listPrograms · public endpoint (no bearer token required) */
  async affiliate_listPrograms(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/programs', { method: 'GET' });
  }

  /** POST /api/v1/affiliate/programs · operationId: affiliate_createOrUpdateProgram · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_createOrUpdateProgram(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/programs', { method: 'POST', body });
  }

  /** GET /api/v1/affiliate/programs/{id} · operationId: affiliate_getProgram · public endpoint (no bearer token required) */
  async affiliate_getProgram(id: string): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/programs/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/affiliate/r/{code} · operationId: affiliate_resolveLink · public endpoint (no bearer token required) */
  async affiliate_resolveLink(code: string): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/r/{code}', { method: 'GET', pathParams: { code } });
  }

  /** GET /api/v1/affiliate/vendor-settings · operationId: affiliate_getVendorSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_getVendorSettings(): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/vendor-settings', { method: 'GET' });
  }

  /** PUT /api/v1/affiliate/vendor-settings · operationId: affiliate_updateVendorSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async affiliate_updateVendorSettings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/affiliate/vendor-settings', { method: 'PUT', body });
  }

  /** GET /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentMarketplace_listInstallations(): Promise<unknown> {
    return this.client.request('/api/v1/agent-marketplace/installations', { method: 'GET' });
  }

  /** POST /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_installListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentMarketplace_installListing(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/agent-marketplace/installations', { method: 'POST', body });
  }

  /** GET /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_listListings · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentMarketplace_listListings(): Promise<unknown> {
    return this.client.request('/api/v1/agent-marketplace/listings', { method: 'GET' });
  }

  /** POST /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentMarketplace_createListing(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/agent-marketplace/listings', { method: 'POST', body });
  }

  /** POST /api/v1/agent-marketplace/listings/{id}/approve · operationId: aiAgentMarketplace_approveListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentMarketplace_approveListing(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/agent-marketplace/listings/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-agent/public/messages · operationId: aiAgent_publicMessage · public endpoint (no bearer token required) */
  async aiAgent_publicMessage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/public/messages', { method: 'POST', body });
  }

  /** GET /api/v1/ai-agent/runtime/health · operationId: aiAgent_health · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_health(): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/runtime/health', { method: 'GET' });
  }

  /** GET /api/v1/ai-agent/sessions · operationId: aiAgent_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_listSessions(): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/sessions', { method: 'GET' });
  }

  /** POST /api/v1/ai-agent/sessions · operationId: aiAgent_createSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_createSession(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/sessions', { method: 'POST', body });
  }

  /** GET /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_history · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_history(sessionId: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/sessions/{sessionId}/messages', { method: 'GET', pathParams: { sessionId } });
  }

  /** POST /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_sendMessage(sessionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/sessions/{sessionId}/messages', { method: 'POST', pathParams: { sessionId }, body });
  }

  /** POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve · operationId: aiAgent_approve · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_approve(sessionId: string, messageId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve', { method: 'POST', pathParams: { sessionId, messageId }, body });
  }

  /** POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm · operationId: aiAgent_approve_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_approve_2(sessionId: string, messageId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm', { method: 'POST', pathParams: { sessionId, messageId }, body });
  }

  /** GET /api/v1/ai-agent/tools · operationId: aiAgent_tools · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgent_tools(): Promise<unknown> {
    return this.client.request('/api/v1/ai-agent/tools', { method: 'GET' });
  }

  /** GET /api/v1/ai-agents/agents/{agentId}/memories · operationId: aiAgentOs_listMemories · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_listMemories(agentId: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/agents/{agentId}/memories', { method: 'GET', pathParams: { agentId } });
  }

  /** POST /api/v1/ai-agents/customer-care-workforce · operationId: aiAgentOs_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_registerWorkforce(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/customer-care-workforce', { method: 'POST', body });
  }

  /** GET /api/v1/ai-agents/departments · operationId: aiAgentOs_listDepartments · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_listDepartments(): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/departments', { method: 'GET' });
  }

  /** POST /api/v1/ai-agents/departments · operationId: aiAgentOs_createDepartment · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_createDepartment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/departments', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/memories · operationId: aiAgentOs_addMemory · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_addMemory(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/memories', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/metrics · operationId: aiAgentOs_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_recordMetric(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/metrics', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/permissions · operationId: aiAgentOs_grantPermission · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_grantPermission(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/permissions', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/prompt-versions · operationId: aiAgentOs_addPromptVersion · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_addPromptVersion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/prompt-versions', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/sessions · operationId: aiAgentOs_openSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_openSession(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/sessions', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/sessions/{id}/handoff · operationId: aiAgentOs_handoff · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_handoff(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/sessions/{id}/handoff', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-agents/tools · operationId: aiAgentOs_addTool · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_addTool(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/tools', { method: 'POST', body });
  }

  /** POST /api/v1/ai-agents/visual-discovery · operationId: aiAgentOs_visualDiscovery · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAgentOs_visualDiscovery(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-agents/visual-discovery', { method: 'POST', body });
  }

  /** GET /api/v1/ai-audit-logs · operationId: aiAuditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAuditLog_get_(): Promise<unknown> {
    return this.client.request('/api/v1/ai-audit-logs', { method: 'GET' });
  }

  /** POST /api/v1/ai-audit-logs · operationId: aiAuditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAuditLog_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-audit-logs', { method: 'POST', body });
  }

  /** GET /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAuditLog_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-audit-logs/{id}', { method: 'GET', pathParams: { id } });
  }

  /** DELETE /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAuditLog_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-audit-logs/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/ai-audit-logs/by-date · operationId: aiAuditLog_get_by_date · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAuditLog_get_by_date(): Promise<unknown> {
    return this.client.request('/api/v1/ai-audit-logs/by-date', { method: 'GET' });
  }

  /** GET /api/v1/ai-audit-logs/high-risk · operationId: aiAuditLog_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAuditLog_get_high_risk(): Promise<unknown> {
    return this.client.request('/api/v1/ai-audit-logs/high-risk', { method: 'GET' });
  }

  /** POST /api/v1/ai-commerce-assistant/messages/{messageId}/feedback · operationId: commerceAssistant_feedbackHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceAssistant_feedbackHandler(messageId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-commerce-assistant/messages/{messageId}/feedback', { method: 'POST', pathParams: { messageId }, body });
  }

  /** GET /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_listSessionsHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceAssistant_listSessionsHandler(): Promise<unknown> {
    return this.client.request('/api/v1/ai-commerce-assistant/sessions', { method: 'GET' });
  }

  /** POST /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_createSessionHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceAssistant_createSessionHandler(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-commerce-assistant/sessions', { method: 'POST', body });
  }

  /** GET /api/v1/ai-commerce-assistant/sessions/{sessionKey} · operationId: commerceAssistant_getSessionHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceAssistant_getSessionHandler(sessionKey: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-commerce-assistant/sessions/{sessionKey}', { method: 'GET', pathParams: { sessionKey } });
  }

  /** POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate · operationId: commerceAssistant_escalateHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceAssistant_escalateHandler(sessionKey: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate', { method: 'POST', pathParams: { sessionKey }, body });
  }

  /** POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages · operationId: commerceAssistant_sendMessageHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceAssistant_sendMessageHandler(sessionKey: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages', { method: 'POST', pathParams: { sessionKey }, body });
  }

  /** GET /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiCommunityAssistant_get_(): Promise<unknown> {
    return this.client.request('/api/v1/ai-community-assistants', { method: 'GET' });
  }

  /** POST /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiCommunityAssistant_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-community-assistants', { method: 'POST', body });
  }

  /** GET /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiCommunityAssistant_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-community-assistants/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiCommunityAssistant_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-community-assistants/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiCommunityAssistant_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-community-assistants/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** PATCH /api/v1/ai-community-assistants/{id}/toggle · operationId: aiCommunityAssistant_patch_id_toggle · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiCommunityAssistant_patch_id_toggle(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-community-assistants/{id}/toggle', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiLearningAssistant_get_(): Promise<unknown> {
    return this.client.request('/api/v1/ai-learning-assistants', { method: 'GET' });
  }

  /** POST /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiLearningAssistant_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-learning-assistants', { method: 'POST', body });
  }

  /** GET /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiLearningAssistant_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-learning-assistants/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiLearningAssistant_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-learning-assistants/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiLearningAssistant_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-learning-assistants/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/ai-model-versions · operationId: aiModelVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiModelVersion_get_(): Promise<unknown> {
    return this.client.request('/api/v1/ai-model-versions', { method: 'GET' });
  }

  /** POST /api/v1/ai-model-versions · operationId: aiModelVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiModelVersion_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-model-versions', { method: 'POST', body });
  }

  /** GET /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiModelVersion_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-model-versions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiModelVersion_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-model-versions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiModelVersion_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-model-versions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/ai-model-versions/latest/{modelId} · operationId: aiModelVersion_get_latest_modelId · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiModelVersion_get_latest_modelId(modelId: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-model-versions/latest/{modelId}', { method: 'GET', pathParams: { modelId } });
  }

  /** GET /api/v1/ai-soc/agents · operationId: aiSOC_listAgents · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_listAgents(): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/agents', { method: 'GET' });
  }

  /** POST /api/v1/ai-soc/agents · operationId: aiSOC_spawnAgent · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_spawnAgent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/agents', { method: 'POST', body });
  }

  /** POST /api/v1/ai-soc/agents/{id}/heartbeat · operationId: aiSOC_heartbeatAgent · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_heartbeatAgent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/agents/{id}/heartbeat', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-soc/agents/{id}/retire · operationId: aiSOC_retireAgent · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_retireAgent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/agents/{id}/retire', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-soc/behavior-profiles · operationId: aiSOC_upsertBehavior · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_upsertBehavior(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/behavior-profiles', { method: 'POST', body });
  }

  /** GET /api/v1/ai-soc/dashboard · operationId: aiSOC_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/dashboard', { method: 'GET' });
  }

  /** POST /api/v1/ai-soc/device-profiles · operationId: aiSOC_upsertDevice · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_upsertDevice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/device-profiles', { method: 'POST', body });
  }

  /** GET /api/v1/ai-soc/events · operationId: aiSOC_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_listEvents(): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/events', { method: 'GET' });
  }

  /** POST /api/v1/ai-soc/events · operationId: aiSOC_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_createEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/events', { method: 'POST', body });
  }

  /** GET /api/v1/ai-soc/feeds · operationId: aiSOC_listFeeds · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_listFeeds(): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/feeds', { method: 'GET' });
  }

  /** POST /api/v1/ai-soc/feeds · operationId: aiSOC_registerFeed · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_registerFeed(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/feeds', { method: 'POST', body });
  }

  /** PUT /api/v1/ai-soc/feeds/{id}/update · operationId: aiSOC_updateFeed · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_updateFeed(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/feeds/{id}/update', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-soc/incidents · operationId: aiSOC_createIncident · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_createIncident(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/incidents', { method: 'POST', body });
  }

  /** PUT /api/v1/ai-soc/incidents/{id}/resolve · operationId: aiSOC_resolveIncident · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_resolveIncident(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/incidents/{id}/resolve', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/ai-soc/predictions · operationId: aiSOC_listPredictions · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_listPredictions(): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/predictions', { method: 'GET' });
  }

  /** POST /api/v1/ai-soc/predictions · operationId: aiSOC_createPrediction · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_createPrediction(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/predictions', { method: 'POST', body });
  }

  /** GET /api/v1/ai-soc/reports · operationId: aiSOC_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_listReports(): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/reports', { method: 'GET' });
  }

  /** POST /api/v1/ai-soc/reports · operationId: aiSOC_generateReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_generateReport(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/reports', { method: 'POST', body });
  }

  /** POST /api/v1/ai-soc/responses · operationId: aiSOC_executeResponse · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_executeResponse(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/responses', { method: 'POST', body });
  }

  /** GET /api/v1/ai-soc/risk/users/{userId} · operationId: aiSOC_userRisk · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiSOC_userRisk(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-soc/risk/users/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** GET /api/v1/ai-training-datasets · operationId: aiTrainingDataset_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_get_(): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets', { method: 'GET' });
  }

  /** POST /api/v1/ai-training-datasets · operationId: aiTrainingDataset_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets', { method: 'POST', body });
  }

  /** GET /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/ai-training-datasets/by-size · operationId: aiTrainingDataset_get_by_size · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_get_by_size(): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets/by-size', { method: 'GET' });
  }

  /** GET /api/v1/ai-training-datasets/statistics · operationId: aiTrainingDataset_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiTrainingDataset_get_statistics(): Promise<unknown> {
    return this.client.request('/api/v1/ai-training-datasets/statistics', { method: 'GET' });
  }

  /** PATCH /api/v1/ai-workforce/agents/{agentType} · operationId: aiWorkforce_setAgentStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_setAgentStatus(agentType: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/agents/{agentType}', { method: 'PATCH', pathParams: { agentType }, body });
  }

  /** PUT /api/v1/ai-workforce/agents/{agentType}/tools · operationId: aiWorkforce_setAgentTool · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_setAgentTool(agentType: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/agents/{agentType}/tools', { method: 'PUT', pathParams: { agentType }, body });
  }

  /** GET /api/v1/ai-workforce/audit · operationId: aiWorkforce_auditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_auditTrail(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/audit', { method: 'GET' });
  }

  /** GET /api/v1/ai-workforce/autonomy · operationId: aiWorkforce_autonomyOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_autonomyOverview(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/autonomy', { method: 'GET' });
  }

  /** GET /api/v1/ai-workforce/findings · operationId: aiWorkforce_listFindings · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_listFindings(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/findings', { method: 'GET' });
  }

  /** POST /api/v1/ai-workforce/findings/{id}/resolve · operationId: aiWorkforce_resolveFinding · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_resolveFinding(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/findings/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ai-workforce/goals · operationId: aiWorkforce_listGoals · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_listGoals(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals', { method: 'GET' });
  }

  /** POST /api/v1/ai-workforce/goals · operationId: aiWorkforce_createGoal · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_createGoal(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals', { method: 'POST', body });
  }

  /** GET /api/v1/ai-workforce/goals/{id} · operationId: aiWorkforce_getGoal · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_getGoal(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/ai-workforce/goals/{id}/approve · operationId: aiWorkforce_approveGoalPlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_approveGoalPlan(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/goals/{id}/cancel · operationId: aiWorkforce_cancelGoal · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_cancelGoal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/goals/{id}/reject · operationId: aiWorkforce_rejectGoalPlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_rejectGoalPlan(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals/{id}/reject', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/goals/{id}/run · operationId: aiWorkforce_runGoal · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_runGoal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/goals/{id}/run', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ai-workforce/halt · operationId: aiWorkforce_getHalt · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_getHalt(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/halt', { method: 'GET' });
  }

  /** POST /api/v1/ai-workforce/halt · operationId: aiWorkforce_setHalt · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_setHalt(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/halt', { method: 'POST', body });
  }

  /** GET /api/v1/ai-workforce/insights · operationId: aiWorkforce_learningInsights · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_learningInsights(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/insights', { method: 'GET' });
  }

  /** GET /api/v1/ai-workforce/messages · operationId: aiWorkforce_listAgentMessages · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_listAgentMessages(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/messages', { method: 'GET' });
  }

  /** GET /api/v1/ai-workforce/overview · operationId: aiWorkforce_overview · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_overview(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/overview', { method: 'GET' });
  }

  /** GET /api/v1/ai-workforce/runtime · operationId: aiWorkforce_runtimeStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_runtimeStatus(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/runtime', { method: 'GET' });
  }

  /** POST /api/v1/ai-workforce/sessions/{sessionKey}/resume · operationId: aiWorkforce_resumeSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_resumeSession(sessionKey: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/sessions/{sessionKey}/resume', { method: 'POST', pathParams: { sessionKey }, body });
  }

  /** POST /api/v1/ai-workforce/sweep · operationId: aiWorkforce_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_runSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/sweep', { method: 'POST', body });
  }

  /** GET /api/v1/ai-workforce/tasks · operationId: aiWorkforce_listTasks · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_listTasks(): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks', { method: 'GET' });
  }

  /** POST /api/v1/ai-workforce/tasks · operationId: aiWorkforce_submitTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_submitTask(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks', { method: 'POST', body });
  }

  /** GET /api/v1/ai-workforce/tasks/{id} · operationId: aiWorkforce_getTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_getTask(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/ai-workforce/tasks/{id}/approve · operationId: aiWorkforce_approveTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_approveTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/tasks/{id}/cancel · operationId: aiWorkforce_cancelTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_cancelTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/tasks/{id}/handoff · operationId: aiWorkforce_handoffTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_handoffTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}/handoff', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/tasks/{id}/reject · operationId: aiWorkforce_rejectTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_rejectTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}/reject', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/tasks/{id}/run · operationId: aiWorkforce_runTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_runTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}/run', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ai-workforce/tasks/{id}/summarize · operationId: aiWorkforce_summarizeTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiWorkforce_summarizeTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai-workforce/tasks/{id}/summarize', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ai/assistant/capabilities · operationId: aiAssistant_capabilities · public endpoint (no bearer token required) */
  async aiAssistant_capabilities(): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/capabilities', { method: 'GET' });
  }

  /** GET /api/v1/ai/assistant/health · operationId: aiAssistant_health · public endpoint (no bearer token required) */
  async aiAssistant_health(): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/health', { method: 'GET' });
  }

  /** DELETE /api/v1/ai/assistant/history · operationId: aiAssistant_clearHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_clearHistory(): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/history', { method: 'DELETE' });
  }

  /** GET /api/v1/ai/assistant/preferences · operationId: aiAssistant_preferences · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_preferences(): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/preferences', { method: 'GET' });
  }

  /** POST /api/v1/ai/assistant/preferences · operationId: aiAssistant_setPreferences · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_setPreferences(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/preferences', { method: 'POST', body });
  }

  /** POST /api/v1/ai/assistant/public/multimodal/turn · operationId: aiAssistant_multimodalTurn · public endpoint (no bearer token required) */
  async aiAssistant_multimodalTurn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/public/multimodal/turn', { method: 'POST', body });
  }

  /** POST /api/v1/ai/assistant/public/turn · operationId: aiAssistant_publicTurn · public endpoint (no bearer token required) */
  async aiAssistant_publicTurn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/public/turn', { method: 'POST', body });
  }

  /** POST /api/v1/ai/assistant/retention/purge · operationId: aiAssistant_retentionPurge · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_retentionPurge(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/retention/purge', { method: 'POST', body });
  }

  /** GET /api/v1/ai/assistant/sessions · operationId: aiAssistant_sessions · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_sessions(): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/sessions', { method: 'GET' });
  }

  /** GET /api/v1/ai/assistant/sessions/{id} · operationId: aiAssistant_sessionHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_sessionHistory(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/sessions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm · operationId: aiAssistant_confirm · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_confirm(id: string, messageId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm', { method: 'POST', pathParams: { id, messageId }, body });
  }

  /** POST /api/v1/ai/assistant/turn · operationId: aiAssistant_turn · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiAssistant_turn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ai/assistant/turn', { method: 'POST', body });
  }

  /** GET /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_get_(): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring', { method: 'GET' });
  }

  /** POST /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring', { method: 'POST', body });
  }

  /** GET /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/aml-monitoring/high-risk · operationId: amlTransactionMonitoring_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_get_high_risk(): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring/high-risk', { method: 'GET' });
  }

  /** GET /api/v1/aml-monitoring/statistics · operationId: amlTransactionMonitoring_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
  async amlTransactionMonitoring_get_statistics(): Promise<unknown> {
    return this.client.request('/api/v1/aml-monitoring/statistics', { method: 'GET' });
  }

  /** GET /api/v1/analytics/admin/events · operationId: analytics_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_listEvents(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/admin/events', { method: 'GET' });
  }

  /** GET /api/v1/analytics/admin/stats · operationId: analytics_adminPlatformStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_adminPlatformStats(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/admin/stats', { method: 'GET' });
  }

  /** GET /api/v1/analytics/google-ads/config · operationId: analytics_googleAdsConfig · public endpoint (no bearer token required) */
  async analytics_googleAdsConfig(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/google-ads/config', { method: 'GET' });
  }

  /** POST /api/v1/analytics/google-ads/conversions/claim · operationId: analytics_claimGoogleAdsConversions · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_claimGoogleAdsConversions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/analytics/google-ads/conversions/claim', { method: 'POST', body });
  }

  /** GET /api/v1/analytics/google-analytics/config · operationId: analytics_googleAnalyticsConfig · public endpoint (no bearer token required) */
  async analytics_googleAnalyticsConfig(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/google-analytics/config', { method: 'GET' });
  }

  /** POST /api/v1/analytics/google-analytics/events/claim · operationId: analytics_claimGoogleAnalyticsEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_claimGoogleAnalyticsEvents(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/analytics/google-analytics/events/claim', { method: 'POST', body });
  }

  /** GET /api/v1/analytics/google-analytics/products/screen · operationId: analytics_screenGoogleAnalyticsProducts · public endpoint (no bearer token required) */
  async analytics_screenGoogleAnalyticsProducts(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/google-analytics/products/screen', { method: 'GET' });
  }

  /** GET /api/v1/analytics/meta-pixel/config · operationId: analytics_metaPixelConfig · public endpoint (no bearer token required) */
  async analytics_metaPixelConfig(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/meta-pixel/config', { method: 'GET' });
  }

  /** POST /api/v1/analytics/meta-pixel/conversions/claim · operationId: analytics_claimMetaPixelConversions · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_claimMetaPixelConversions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/analytics/meta-pixel/conversions/claim', { method: 'POST', body });
  }

  /** GET /api/v1/analytics/tiktok-pixel/config · operationId: analytics_tiktokPixelConfig · public endpoint (no bearer token required) */
  async analytics_tiktokPixelConfig(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/tiktok-pixel/config', { method: 'GET' });
  }

  /** POST /api/v1/analytics/tiktok-pixel/conversions/claim · operationId: analytics_claimTikTokPixelConversions · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_claimTikTokPixelConversions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/analytics/tiktok-pixel/conversions/claim', { method: 'POST', body });
  }

  /** POST /api/v1/analytics/tiktok-pixel/diagnostics · operationId: analytics_reportTikTokPixelDiagnostics · public endpoint (no bearer token required) */
  async analytics_reportTikTokPixelDiagnostics(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/analytics/tiktok-pixel/diagnostics', { method: 'POST', body });
  }

  /** POST /api/v1/analytics/track · operationId: analytics_trackEvent · public endpoint (no bearer token required) */
  async analytics_trackEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/analytics/track', { method: 'POST', body });
  }

  /** GET /api/v1/analytics/vendor/dashboard · operationId: analytics_vendorDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_vendorDashboard(): Promise<unknown> {
    return this.client.request('/api/v1/analytics/vendor/dashboard', { method: 'GET' });
  }

  /** GET /api/v1/analytics/vendor/products/{productId} · operationId: analytics_productPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
  async analytics_productPerformance(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/analytics/vendor/products/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/animal-marketplace/analytics · operationId: animalMarketplace_getAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_getAnalytics(): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/analytics', { method: 'GET' });
  }

  /** POST /api/v1/animal-marketplace/assistant/search · operationId: animalMarketplace_searchAssistant · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_searchAssistant(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/assistant/search', { method: 'POST', body });
  }

  /** GET /api/v1/animal-marketplace/listings · operationId: animalMarketplace_listAnimalListings · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_listAnimalListings(): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/listings', { method: 'GET' });
  }

  /** GET /api/v1/animal-marketplace/listings/{productId} · operationId: animalMarketplace_getAnimalListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_getAnimalListing(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/listings/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/animal-marketplace/listings/{productId}/review · operationId: animalMarketplace_reviewListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_reviewListing(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/listings/{productId}/review', { method: 'POST', pathParams: { productId }, body });
  }

  /** POST /api/v1/animal-marketplace/orders/{orderId}/fulfillment · operationId: animalMarketplace_updateFulfillment · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_updateFulfillment(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/orders/{orderId}/fulfillment', { method: 'POST', pathParams: { orderId }, body });
  }

  /** GET /api/v1/animal-marketplace/policy · operationId: animalMarketplace_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_getPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/policy', { method: 'GET' });
  }

  /** PUT /api/v1/animal-marketplace/policy · operationId: animalMarketplace_upsertPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_upsertPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/policy', { method: 'PUT', body });
  }

  /** POST /api/v1/animal-marketplace/products/{productId}/listing · operationId: animalMarketplace_createAnimalListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_createAnimalListing(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/products/{productId}/listing', { method: 'POST', pathParams: { productId }, body });
  }

  /** POST /api/v1/animal-marketplace/sellers/{vendorId}/review · operationId: animalMarketplace_reviewSeller · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_reviewSeller(vendorId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/sellers/{vendorId}/review', { method: 'POST', pathParams: { vendorId }, body });
  }

  /** POST /api/v1/animal-marketplace/sellers/apply · operationId: animalMarketplace_applySeller · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_applySeller(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/sellers/apply', { method: 'POST', body });
  }

  /** GET /api/v1/animal-marketplace/sellers/me · operationId: animalMarketplace_getMyEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
  async animalMarketplace_getMyEligibility(): Promise<unknown> {
    return this.client.request('/api/v1/animal-marketplace/sellers/me', { method: 'GET' });
  }

  /** GET /api/v1/announcements · operationId: announcement_list · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_list(): Promise<unknown> {
    return this.client.request('/api/v1/announcements', { method: 'GET' });
  }

  /** POST /api/v1/announcements · operationId: announcement_create_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_create_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements', { method: 'POST', body });
  }

  /** PUT /api/v1/announcements/{id} · operationId: announcement_update · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_update(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/announcements/{id}/analytics · operationId: announcement_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_analytics(id: string): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/analytics', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/announcements/{id}/click · operationId: announcement_click · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_click(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/click', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/announcements/{id}/dismiss · operationId: announcement_dismiss · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_dismiss(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/dismiss', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/announcements/{id}/dispatch · operationId: announcement_dispatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_dispatch(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/dispatch', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/announcements/{id}/impression · operationId: announcement_impression · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_impression(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/impression', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/announcements/{id}/preview · operationId: announcement_preview · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_preview(id: string): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/preview', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/announcements/{id}/status · operationId: announcement_setStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_setStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/{id}/status', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/announcements/bar · operationId: announcement_bar · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_bar(): Promise<unknown> {
    return this.client.request('/api/v1/announcements/bar', { method: 'GET' });
  }

  /** GET /api/v1/announcements/campaigns/{campaign}/analytics · operationId: announcement_campaignAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_campaignAnalytics(campaign: string): Promise<unknown> {
    return this.client.request('/api/v1/announcements/campaigns/{campaign}/analytics', { method: 'GET', pathParams: { campaign } });
  }

  /** POST /api/v1/announcements/click · operationId: announcement_campaignClick · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_campaignClick(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/click', { method: 'POST', body });
  }

  /** POST /api/v1/announcements/vendors/me · operationId: announcement_create · requires bearer JWT (tenant scoping server-side via RLS) */
  async announcement_create(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/announcements/vendors/me', { method: 'POST', body });
  }

  /** GET /api/v1/anomaly-detection · operationId: anomalyDetection_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_get_(): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection', { method: 'GET' });
  }

  /** POST /api/v1/anomaly-detection · operationId: anomalyDetection_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection', { method: 'POST', body });
  }

  /** GET /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/anomaly-detection/{id}/false-positive · operationId: anomalyDetection_post_id_false_positive · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_post_id_false_positive(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/{id}/false-positive', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/anomaly-detection/{id}/resolve · operationId: anomalyDetection_post_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_post_id_resolve(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/anomaly-detection/high-severity · operationId: anomalyDetection_get_high_severity · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_get_high_severity(): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/high-severity', { method: 'GET' });
  }

  /** GET /api/v1/anomaly-detection/statistics · operationId: anomalyDetection_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
  async anomalyDetection_get_statistics(): Promise<unknown> {
    return this.client.request('/api/v1/anomaly-detection/statistics', { method: 'GET' });
  }

  /** GET /api/v1/api-gateways · operationId: apiGateway_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiGateway_get_(): Promise<unknown> {
    return this.client.request('/api/v1/api-gateways', { method: 'GET' });
  }

  /** POST /api/v1/api-gateways · operationId: apiGateway_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiGateway_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-gateways', { method: 'POST', body });
  }

  /** GET /api/v1/api-gateways/{id} · operationId: apiGateway_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiGateway_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-gateways/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/api-gateways/{id} · operationId: apiGateway_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiGateway_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-gateways/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/api-gateways/{id} · operationId: apiGateway_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiGateway_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-gateways/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/api-keys · operationId: apiKey_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiKey_get_(): Promise<unknown> {
    return this.client.request('/api/v1/api-keys', { method: 'GET' });
  }

  /** POST /api/v1/api-keys · operationId: apiKey_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiKey_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-keys', { method: 'POST', body });
  }

  /** GET /api/v1/api-keys/{id} · operationId: apiKey_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiKey_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-keys/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/api-keys/{id} · operationId: apiKey_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiKey_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-keys/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/api-keys/{id} · operationId: apiKey_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiKey_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-keys/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/api-keys/prefix/{keyPrefix} · operationId: apiKey_get_prefix_keyPrefix · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiKey_get_prefix_keyPrefix(keyPrefix: string): Promise<unknown> {
    return this.client.request('/api/v1/api-keys/prefix/{keyPrefix}', { method: 'GET', pathParams: { keyPrefix } });
  }

  /** GET /api/v1/api-lifecycles · operationId: apiLifecycle_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiLifecycle_get_(): Promise<unknown> {
    return this.client.request('/api/v1/api-lifecycles', { method: 'GET' });
  }

  /** POST /api/v1/api-lifecycles · operationId: apiLifecycle_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiLifecycle_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-lifecycles', { method: 'POST', body });
  }

  /** GET /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiLifecycle_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-lifecycles/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiLifecycle_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-lifecycles/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiLifecycle_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-lifecycles/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/api-lifecycles/api/{apiId}/version/{version} · operationId: apiLifecycle_get_api_apiId_version_version · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiLifecycle_get_api_apiId_version_version(apiId: string, version: string): Promise<unknown> {
    return this.client.request('/api/v1/api-lifecycles/api/{apiId}/version/{version}', { method: 'GET', pathParams: { apiId, version } });
  }

  /** GET /api/v1/api-marketplaces · operationId: apiMarketplace_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMarketplace_get_(): Promise<unknown> {
    return this.client.request('/api/v1/api-marketplaces', { method: 'GET' });
  }

  /** POST /api/v1/api-marketplaces · operationId: apiMarketplace_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMarketplace_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-marketplaces', { method: 'POST', body });
  }

  /** GET /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMarketplace_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-marketplaces/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMarketplace_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-marketplaces/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMarketplace_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-marketplaces/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/api-marketplaces/api/{apiId} · operationId: apiMarketplace_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMarketplace_get_api_apiId(apiId: string): Promise<unknown> {
    return this.client.request('/api/v1/api-marketplaces/api/{apiId}', { method: 'GET', pathParams: { apiId } });
  }

  /** GET /api/v1/api-monetization · operationId: apiMonetization_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMonetization_get_(): Promise<unknown> {
    return this.client.request('/api/v1/api-monetization', { method: 'GET' });
  }

  /** POST /api/v1/api-monetization · operationId: apiMonetization_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMonetization_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-monetization', { method: 'POST', body });
  }

  /** GET /api/v1/api-monetization/{id} · operationId: apiMonetization_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMonetization_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-monetization/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/api-monetization/{id} · operationId: apiMonetization_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMonetization_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/api-monetization/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/api-monetization/{id} · operationId: apiMonetization_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMonetization_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/api-monetization/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/api-monetization/api/{apiId} · operationId: apiMonetization_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS) */
  async apiMonetization_get_api_apiId(apiId: string): Promise<unknown> {
    return this.client.request('/api/v1/api-monetization/api/{apiId}', { method: 'GET', pathParams: { apiId } });
  }

  /** GET /api/v1/app-permissions · operationId: appPermission_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appPermission_get_(): Promise<unknown> {
    return this.client.request('/api/v1/app-permissions', { method: 'GET' });
  }

  /** POST /api/v1/app-permissions · operationId: appPermission_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appPermission_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-permissions', { method: 'POST', body });
  }

  /** GET /api/v1/app-permissions/{id} · operationId: appPermission_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appPermission_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-permissions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/app-permissions/{id} · operationId: appPermission_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appPermission_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-permissions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/app-permissions/{id} · operationId: appPermission_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appPermission_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-permissions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/app-permissions/app/{appId}/permission/{permission} · operationId: appPermission_get_app_appId_permission_permission · requires bearer JWT (tenant scoping server-side via RLS) */
  async appPermission_get_app_appId_permission_permission(appId: string, permission: string): Promise<unknown> {
    return this.client.request('/api/v1/app-permissions/app/{appId}/permission/{permission}', { method: 'GET', pathParams: { appId, permission } });
  }

  /** GET /api/v1/app-reviews · operationId: appReview_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_get_(): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews', { method: 'GET' });
  }

  /** POST /api/v1/app-reviews · operationId: appReview_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews', { method: 'POST', body });
  }

  /** GET /api/v1/app-reviews/{id} · operationId: appReview_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/app-reviews/{id} · operationId: appReview_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/app-reviews/{id} · operationId: appReview_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/app-reviews/app/{appId}/average-rating · operationId: appReview_get_app_appId_average_rating · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_get_app_appId_average_rating(appId: string): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews/app/{appId}/average-rating', { method: 'GET', pathParams: { appId } });
  }

  /** GET /api/v1/app-reviews/app/{appId}/user/{userId} · operationId: appReview_get_app_appId_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
  async appReview_get_app_appId_user_userId(appId: string, userId: string): Promise<unknown> {
    return this.client.request('/api/v1/app-reviews/app/{appId}/user/{userId}', { method: 'GET', pathParams: { appId, userId } });
  }

  /** GET /api/v1/app-store-apps · operationId: appStoreApp_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_get_(): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps', { method: 'GET' });
  }

  /** POST /api/v1/app-store-apps · operationId: appStoreApp_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps', { method: 'POST', body });
  }

  /** GET /api/v1/app-store-apps/{id} · operationId: appStoreApp_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/app-store-apps/{id} · operationId: appStoreApp_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/app-store-apps/{id} · operationId: appStoreApp_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/app-store-apps/{id}/increment-installs · operationId: appStoreApp_post_id_increment_installs · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_post_id_increment_installs(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps/{id}/increment-installs', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/app-store-apps/slug/{slug} · operationId: appStoreApp_get_slug_slug · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreApp_get_slug_slug(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-apps/slug/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** GET /api/v1/app-store-versions · operationId: appStoreVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_get_(): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions', { method: 'GET' });
  }

  /** POST /api/v1/app-store-versions · operationId: appStoreVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions', { method: 'POST', body });
  }

  /** GET /api/v1/app-store-versions/{id} · operationId: appStoreVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/app-store-versions/{id} · operationId: appStoreVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/app-store-versions/{id} · operationId: appStoreVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/app-store-versions/app/{appId}/latest · operationId: appStoreVersion_get_app_appId_latest · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_get_app_appId_latest(appId: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions/app/{appId}/latest', { method: 'GET', pathParams: { appId } });
  }

  /** GET /api/v1/app-store-versions/app/{appId}/version/{version} · operationId: appStoreVersion_get_app_appId_version_version · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStoreVersion_get_app_appId_version_version(appId: string, version: string): Promise<unknown> {
    return this.client.request('/api/v1/app-store-versions/app/{appId}/version/{version}', { method: 'GET', pathParams: { appId, version } });
  }

  /** GET /api/v1/app-store/apps · operationId: appStore_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStore_listApps(): Promise<unknown> {
    return this.client.request('/api/v1/app-store/apps', { method: 'GET' });
  }

  /** POST /api/v1/app-store/apps · operationId: appStore_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStore_createApp(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store/apps', { method: 'POST', body });
  }

  /** POST /api/v1/app-store/apps/{id}/install · operationId: appStore_installApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStore_installApp(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store/apps/{id}/install', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/app-store/apps/{id}/reviews · operationId: appStore_addReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStore_addReview(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store/apps/{id}/reviews', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/app-store/apps/{id}/versions · operationId: appStore_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
  async appStore_createVersion(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/app-store/apps/{id}/versions', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/applause/{targetType}/{targetId} · operationId: applause_getApplauseState · public endpoint (no bearer token required) */
  async applause_getApplauseState(targetType: string, targetId: string): Promise<unknown> {
    return this.client.request('/api/v1/applause/{targetType}/{targetId}', { method: 'GET', pathParams: { targetType, targetId } });
  }

  /** POST /api/v1/applause/{targetType}/{targetId} · operationId: applause_applyApplause · requires bearer JWT (tenant scoping server-side via RLS) */
  async applause_applyApplause(targetType: string, targetId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/applause/{targetType}/{targetId}', { method: 'POST', pathParams: { targetType, targetId }, body });
  }

  /** PUT /api/v1/applause/{targetType}/{targetId}/enabled · operationId: applause_put_targetType_targetId_enabled · requires bearer JWT (tenant scoping server-side via RLS) */
  async applause_put_targetType_targetId_enabled(targetType: string, targetId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/applause/{targetType}/{targetId}/enabled', { method: 'PUT', pathParams: { targetType, targetId }, body });
  }

  /** GET /api/v1/applause/admin/suspicious · operationId: applause_get_admin_suspicious · requires bearer JWT (tenant scoping server-side via RLS) */
  async applause_get_admin_suspicious(): Promise<unknown> {
    return this.client.request('/api/v1/applause/admin/suspicious', { method: 'GET' });
  }

  /** GET /api/v1/applause/vendor/stats · operationId: applause_vendorApplauseStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async applause_vendorApplauseStats(): Promise<unknown> {
    return this.client.request('/api/v1/applause/vendor/stats', { method: 'GET' });
  }

  /** POST /api/v1/appointments/{id}/cancel · operationId: appointment_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
  async appointment_cancel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/appointments/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/appointments/{id}/reschedule · operationId: appointment_reschedule · requires bearer JWT (tenant scoping server-side via RLS) */
  async appointment_reschedule(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/appointments/{id}/reschedule', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/appointments/{productId}/book · operationId: appointment_book · requires bearer JWT (tenant scoping server-side via RLS) */
  async appointment_book(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/appointments/{productId}/book', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/appointments/my/upcoming · operationId: appointment_upcoming · requires bearer JWT (tenant scoping server-side via RLS) */
  async appointment_upcoming(): Promise<unknown> {
    return this.client.request('/api/v1/appointments/my/upcoming', { method: 'GET' });
  }

  /** GET /api/v1/appointments/vendor · operationId: appointment_listVendor · requires bearer JWT (tenant scoping server-side via RLS) */
  async appointment_listVendor(): Promise<unknown> {
    return this.client.request('/api/v1/appointments/vendor', { method: 'GET' });
  }

  /** GET /api/v1/appointments/vendor/{productId} · operationId: appointment_listVendor_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async appointment_listVendor_2(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/appointments/vendor/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/architecture-decisions · operationId: architectureDecision_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async architectureDecision_get_(): Promise<unknown> {
    return this.client.request('/api/v1/architecture-decisions', { method: 'GET' });
  }

  /** POST /api/v1/architecture-decisions · operationId: architectureDecision_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async architectureDecision_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/architecture-decisions', { method: 'POST', body });
  }

  /** GET /api/v1/architecture-decisions/{id} · operationId: architectureDecision_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async architectureDecision_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/architecture-decisions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/architecture-decisions/{id} · operationId: architectureDecision_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async architectureDecision_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/architecture-decisions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/architecture-decisions/{id} · operationId: architectureDecision_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async architectureDecision_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/architecture-decisions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/assessment-results · operationId: assessmentResult_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessmentResult_get_(): Promise<unknown> {
    return this.client.request('/api/v1/assessment-results', { method: 'GET' });
  }

  /** POST /api/v1/assessment-results · operationId: assessmentResult_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessmentResult_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/assessment-results', { method: 'POST', body });
  }

  /** GET /api/v1/assessment-results/{id} · operationId: assessmentResult_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessmentResult_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/assessment-results/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/assessment-results/{id} · operationId: assessmentResult_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessmentResult_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/assessment-results/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/assessment-results/{id} · operationId: assessmentResult_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessmentResult_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/assessment-results/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/assessment-results/assessment/{assessmentId}/user/{userId} · operationId: assessmentResult_get_assessment_assessmentId_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessmentResult_get_assessment_assessmentId_user_userId(assessmentId: string, userId: string): Promise<unknown> {
    return this.client.request('/api/v1/assessment-results/assessment/{assessmentId}/user/{userId}', { method: 'GET', pathParams: { assessmentId, userId } });
  }

  /** GET /api/v1/assessments · operationId: assessment_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessment_get_(): Promise<unknown> {
    return this.client.request('/api/v1/assessments', { method: 'GET' });
  }

  /** POST /api/v1/assessments · operationId: assessment_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessment_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/assessments', { method: 'POST', body });
  }

  /** GET /api/v1/assessments/{id} · operationId: assessment_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessment_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/assessments/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/assessments/{id} · operationId: assessment_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessment_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/assessments/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/assessments/{id} · operationId: assessment_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assessment_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/assessments/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/asset-assignments · operationId: assetAssignment_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_get_(): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments', { method: 'GET' });
  }

  /** POST /api/v1/asset-assignments · operationId: assetAssignment_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments', { method: 'POST', body });
  }

  /** GET /api/v1/asset-assignments/{id} · operationId: assetAssignment_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/asset-assignments/{id} · operationId: assetAssignment_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/asset-assignments/{id} · operationId: assetAssignment_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/asset-assignments/{id}/return · operationId: assetAssignment_post_id_return · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_post_id_return(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments/{id}/return', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/asset-assignments/asset/{assetId}/current · operationId: assetAssignment_get_asset_assetId_current · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAssignment_get_asset_assetId_current(assetId: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-assignments/asset/{assetId}/current', { method: 'GET', pathParams: { assetId } });
  }

  /** GET /api/v1/asset-audits · operationId: assetAudit_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_get_(): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits', { method: 'GET' });
  }

  /** POST /api/v1/asset-audits · operationId: assetAudit_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits', { method: 'POST', body });
  }

  /** GET /api/v1/asset-audits/{id} · operationId: assetAudit_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/asset-audits/{id} · operationId: assetAudit_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/asset-audits/{id} · operationId: assetAudit_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/asset-audits/{id}/close · operationId: assetAudit_post_id_close · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_post_id_close(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits/{id}/close', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/asset-audits/asset/{assetId}/latest · operationId: assetAudit_get_asset_assetId_latest · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetAudit_get_asset_assetId_latest(assetId: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-audits/asset/{assetId}/latest', { method: 'GET', pathParams: { assetId } });
  }

  /** GET /api/v1/asset-depreciation · operationId: assetDepreciation_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_get_(): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation', { method: 'GET' });
  }

  /** POST /api/v1/asset-depreciation · operationId: assetDepreciation_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation', { method: 'POST', body });
  }

  /** GET /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/asset-depreciation/asset/{assetId}/history · operationId: assetDepreciation_get_asset_assetId_history · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_get_asset_assetId_history(assetId: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation/asset/{assetId}/history', { method: 'GET', pathParams: { assetId } });
  }

  /** GET /api/v1/asset-depreciation/asset/{assetId}/period/{period} · operationId: assetDepreciation_get_asset_assetId_period_period · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_get_asset_assetId_period_period(assetId: string, period: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation/asset/{assetId}/period/{period}', { method: 'GET', pathParams: { assetId, period } });
  }

  /** GET /api/v1/asset-depreciation/asset/{assetId}/total · operationId: assetDepreciation_get_asset_assetId_total · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetDepreciation_get_asset_assetId_total(assetId: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-depreciation/asset/{assetId}/total', { method: 'GET', pathParams: { assetId } });
  }

  /** GET /api/v1/asset-maintenance · operationId: assetMaintenance_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_get_(): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance', { method: 'GET' });
  }

  /** POST /api/v1/asset-maintenance · operationId: assetMaintenance_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance', { method: 'POST', body });
  }

  /** GET /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/asset-maintenance/{id}/complete · operationId: assetMaintenance_post_id_complete · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_post_id_complete(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/{id}/complete', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/asset-maintenance/{id}/start · operationId: assetMaintenance_post_id_start · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_post_id_start(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/{id}/start', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/asset-maintenance/overdue · operationId: assetMaintenance_get_overdue · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_get_overdue(): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/overdue', { method: 'GET' });
  }

  /** GET /api/v1/asset-maintenance/upcoming · operationId: assetMaintenance_get_upcoming · requires bearer JWT (tenant scoping server-side via RLS) */
  async assetMaintenance_get_upcoming(): Promise<unknown> {
    return this.client.request('/api/v1/asset-maintenance/upcoming', { method: 'GET' });
  }

  /** GET /api/v1/assets · operationId: asset_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async asset_get_(): Promise<unknown> {
    return this.client.request('/api/v1/assets', { method: 'GET' });
  }

  /** POST /api/v1/assets · operationId: asset_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async asset_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/assets', { method: 'POST', body });
  }

  /** GET /api/v1/assets/{id} · operationId: asset_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async asset_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/assets/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/assets/{id} · operationId: asset_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async asset_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/assets/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/assets/{id} · operationId: asset_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async asset_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/assets/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/attack-predictions · operationId: attackPrediction_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_get_(): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions', { method: 'GET' });
  }

  /** POST /api/v1/attack-predictions · operationId: attackPrediction_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions', { method: 'POST', body });
  }

  /** GET /api/v1/attack-predictions/{id} · operationId: attackPrediction_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/attack-predictions/{id} · operationId: attackPrediction_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/attack-predictions/{id} · operationId: attackPrediction_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/attack-predictions/{id}/dismiss · operationId: attackPrediction_post_id_dismiss · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_post_id_dismiss(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/{id}/dismiss', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/attack-predictions/{id}/mitigate · operationId: attackPrediction_post_id_mitigate · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_post_id_mitigate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/{id}/mitigate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/attack-predictions/high-risk · operationId: attackPrediction_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_get_high_risk(): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/high-risk', { method: 'GET' });
  }

  /** GET /api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId} · operationId: attackPrediction_get_target_targetEntityType_targetEntityId · requires bearer JWT (tenant scoping server-side via RLS) */
  async attackPrediction_get_target_targetEntityType_targetEntityId(targetEntityType: string, targetEntityId: string): Promise<unknown> {
    return this.client.request('/api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId}', { method: 'GET', pathParams: { targetEntityType, targetEntityId } });
  }

  /** GET /api/v1/auctions · operationId: auction_listAuctions · public endpoint (no bearer token required) */
  async auction_listAuctions(): Promise<unknown> {
    return this.client.request('/api/v1/auctions', { method: 'GET' });
  }

  /** POST /api/v1/auctions · operationId: auction_createAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_createAuction(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions', { method: 'POST', body });
  }

  /** GET /api/v1/auctions/{id} · operationId: auction_getAuction · public endpoint (no bearer token required) */
  async auction_getAuction(id: string): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/auctions/{id} · operationId: auction_updateAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_updateAuction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/auctions/{id}/accept-fallback · operationId: auction_acceptFallbackOffer · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_acceptFallbackOffer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/accept-fallback', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/auctions/{id}/bids · operationId: auction_listAuctionBids · public endpoint (no bearer token required) */
  async auction_listAuctionBids(id: string): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/bids', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/auctions/{id}/bids · operationId: auction_placeBid · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_placeBid(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/bids', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/auctions/{id}/buy-now · operationId: auction_buyNow · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_buyNow(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/buy-now', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/auctions/{id}/cancel · operationId: auction_cancelAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_cancelAuction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/auctions/{id}/pay · operationId: auction_finalizeWinnerPurchase · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_finalizeWinnerPurchase(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/pay', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/auctions/{id}/publish · operationId: auction_publishAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_publishAuction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/publish', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/auctions/{id}/vendor-bids · operationId: auction_vendorBidHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_vendorBidHistory(id: string): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/vendor-bids', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/auctions/{id}/watch · operationId: auction_watchAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_watchAuction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/watch', { method: 'POST', pathParams: { id }, body });
  }

  /** DELETE /api/v1/auctions/{id}/watch · operationId: auction_unwatchAuction · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_unwatchAuction(id: string): Promise<unknown> {
    return this.client.request('/api/v1/auctions/{id}/watch', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/auctions/me/auctions · operationId: auction_listMyAuctions · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_listMyAuctions(): Promise<unknown> {
    return this.client.request('/api/v1/auctions/me/auctions', { method: 'GET' });
  }

  /** GET /api/v1/auctions/me/bids · operationId: auction_listMyBids · requires bearer JWT (tenant scoping server-side via RLS) */
  async auction_listMyBids(): Promise<unknown> {
    return this.client.request('/api/v1/auctions/me/bids', { method: 'GET' });
  }

  /** GET /api/v1/auctions/product/{productId} · operationId: auction_getAuctionForProduct · public endpoint (no bearer token required) */
  async auction_getAuctionForProduct(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/auctions/product/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/audit-logs · operationId: auditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_(): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs', { method: 'GET' });
  }

  /** POST /api/v1/audit-logs · operationId: auditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs', { method: 'POST', body });
  }

  /** GET /api/v1/audit-logs/{id} · operationId: auditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/audit-logs/entity/{entityType}/{entityId} · operationId: auditLog_get_entity_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_entity_entityType_entityId(entityType: string, entityId: string): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs/entity/{entityType}/{entityId}', { method: 'GET', pathParams: { entityType, entityId } });
  }

  /** GET /api/v1/audit-logs/recent · operationId: auditLog_get_recent · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_recent(): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs/recent', { method: 'GET' });
  }

  /** GET /api/v1/audit-logs/summary/action · operationId: auditLog_get_summary_action · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_summary_action(): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs/summary/action', { method: 'GET' });
  }

  /** GET /api/v1/audit-logs/summary/entity · operationId: auditLog_get_summary_entity · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_summary_entity(): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs/summary/entity', { method: 'GET' });
  }

  /** GET /api/v1/audit-logs/user/{userId} · operationId: auditLog_get_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
  async auditLog_get_user_userId(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/audit-logs/user/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** POST /api/v1/auth/2fa/verify · operationId: auth_loginWithTwoFactor · public endpoint (no bearer token required) */
  async auth_loginWithTwoFactor(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/2fa/verify', { method: 'POST', body });
  }

  /** POST /api/v1/auth/forgot-password · operationId: auth_requestPasswordReset · public endpoint (no bearer token required) */
  async auth_requestPasswordReset(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/forgot-password', { method: 'POST', body });
  }

  /** POST /api/v1/auth/login · operationId: auth_login · public endpoint (no bearer token required) */
  async auth_login(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/login', { method: 'POST', body });
  }

  /** POST /api/v1/auth/logout · operationId: auth_logout · requires bearer JWT (tenant scoping server-side via RLS) */
  async auth_logout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/logout', { method: 'POST', body });
  }

  /** GET /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback · public endpoint (no bearer token required) */
  async auth_oauthCallback(provider: string): Promise<unknown> {
    return this.client.request('/api/v1/auth/oauth/{provider}/callback', { method: 'GET', pathParams: { provider } });
  }

  /** POST /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback_2 · public endpoint (no bearer token required) */
  async auth_oauthCallback_2(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/oauth/{provider}/callback', { method: 'POST', pathParams: { provider }, body });
  }

  /** POST /api/v1/auth/oauth/{provider}/link/start · operationId: auth_startOauthLink · requires bearer JWT (tenant scoping server-side via RLS) */
  async auth_startOauthLink(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/oauth/{provider}/link/start', { method: 'POST', pathParams: { provider }, body });
  }

  /** GET /api/v1/auth/oauth/{provider}/start · operationId: auth_startOauth · public endpoint (no bearer token required) */
  async auth_startOauth(provider: string): Promise<unknown> {
    return this.client.request('/api/v1/auth/oauth/{provider}/start', { method: 'GET', pathParams: { provider } });
  }

  /** POST /api/v1/auth/oauth/exchange · operationId: auth_exchangeOauthCode · public endpoint (no bearer token required) */
  async auth_exchangeOauthCode(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/oauth/exchange', { method: 'POST', body });
  }

  /** GET /api/v1/auth/providers · operationId: auth_publicProviderConfig · public endpoint (no bearer token required) */
  async auth_publicProviderConfig(): Promise<unknown> {
    return this.client.request('/api/v1/auth/providers', { method: 'GET' });
  }

  /** POST /api/v1/auth/refresh-token · operationId: auth_refreshToken · public endpoint (no bearer token required) */
  async auth_refreshToken(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/refresh-token', { method: 'POST', body });
  }

  /** POST /api/v1/auth/register · operationId: auth_register · public endpoint (no bearer token required) */
  async auth_register(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/register', { method: 'POST', body });
  }

  /** POST /api/v1/auth/reset-password · operationId: auth_resetPassword · public endpoint (no bearer token required) */
  async auth_resetPassword(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/reset-password', { method: 'POST', body });
  }

  /** POST /api/v1/auth/verify-email · operationId: auth_verifyEmail · public endpoint (no bearer token required) */
  async auth_verifyEmail(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/verify-email', { method: 'POST', body });
  }

  /** POST /api/v1/auth/verify-email/change-email · operationId: auth_changeVerificationEmail · requires bearer JWT (tenant scoping server-side via RLS) */
  async auth_changeVerificationEmail(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/verify-email/change-email', { method: 'POST', body });
  }

  /** POST /api/v1/auth/verify-email/resend · operationId: auth_resendVerification · requires bearer JWT (tenant scoping server-side via RLS) */
  async auth_resendVerification(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/auth/verify-email/resend', { method: 'POST', body });
  }

  /** GET /api/v1/automotive/documents · operationId: automotive_get_documents · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_documents(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/documents', { method: 'GET' });
  }

  /** POST /api/v1/automotive/documents · operationId: automotive_post_documents · public endpoint (no bearer token required) */
  async automotive_post_documents(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/documents', { method: 'POST', body });
  }

  /** GET /api/v1/automotive/documents/{id}/download · operationId: automotive_get_documents_id_download · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_documents_id_download(id: string): Promise<unknown> {
    return this.client.request('/api/v1/automotive/documents/{id}/download', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/automotive/home · operationId: automotive_get_home · public endpoint (no bearer token required) */
  async automotive_get_home(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/home', { method: 'GET' });
  }

  /** PATCH /api/v1/automotive/inquiries/{id} · operationId: automotive_patch_inquiries_id · public endpoint (no bearer token required) */
  async automotive_patch_inquiries_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/inquiries/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/automotive/me/inquiries · operationId: automotive_get_me_inquiries · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_me_inquiries(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/me/inquiries', { method: 'GET' });
  }

  /** GET /api/v1/automotive/me/orders · operationId: automotive_get_me_orders · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_me_orders(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/me/orders', { method: 'GET' });
  }

  /** POST /api/v1/automotive/orders/{id}/{action} · operationId: automotive_post_orders_id_action · public endpoint (no bearer token required) */
  async automotive_post_orders_id_action(id: string, action: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/orders/{id}/{action}', { method: 'POST', pathParams: { id, action }, body });
  }

  /** POST /api/v1/automotive/orders/{id}/review · operationId: automotive_post_orders_id_review · public endpoint (no bearer token required) */
  async automotive_post_orders_id_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/orders/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/automotive/seller · operationId: automotive_get_seller · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_seller(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller', { method: 'GET' });
  }

  /** PUT /api/v1/automotive/seller · operationId: automotive_put_seller · public endpoint (no bearer token required) */
  async automotive_put_seller(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller', { method: 'PUT', body });
  }

  /** GET /api/v1/automotive/seller/inquiries · operationId: automotive_get_seller_inquiries · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_seller_inquiries(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/inquiries', { method: 'GET' });
  }

  /** GET /api/v1/automotive/seller/orders · operationId: automotive_get_seller_orders · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_seller_orders(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/orders', { method: 'GET' });
  }

  /** POST /api/v1/automotive/seller/photos · operationId: automotive_post_seller_photos · public endpoint (no bearer token required) */
  async automotive_post_seller_photos(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/photos', { method: 'POST', body });
  }

  /** GET /api/v1/automotive/seller/vehicles · operationId: automotive_get_seller_vehicles · requires bearer JWT (tenant scoping server-side via RLS) */
  async automotive_get_seller_vehicles(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/vehicles', { method: 'GET' });
  }

  /** POST /api/v1/automotive/seller/vehicles · operationId: automotive_post_seller_vehicles · public endpoint (no bearer token required) */
  async automotive_post_seller_vehicles(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/vehicles', { method: 'POST', body });
  }

  /** PUT /api/v1/automotive/seller/vehicles/{id} · operationId: automotive_put_seller_vehicles_id · public endpoint (no bearer token required) */
  async automotive_put_seller_vehicles_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/vehicles/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/automotive/seller/vehicles/{id}/{action} · operationId: automotive_post_seller_vehicles_id_action · public endpoint (no bearer token required) */
  async automotive_post_seller_vehicles_id_action(id: string, action: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/seller/vehicles/{id}/{action}', { method: 'POST', pathParams: { id, action }, body });
  }

  /** GET /api/v1/automotive/vehicles · operationId: automotive_get_vehicles · public endpoint (no bearer token required) */
  async automotive_get_vehicles(): Promise<unknown> {
    return this.client.request('/api/v1/automotive/vehicles', { method: 'GET' });
  }

  /** POST /api/v1/automotive/vehicles/{id}/inquiries · operationId: automotive_post_vehicles_id_inquiries · public endpoint (no bearer token required) */
  async automotive_post_vehicles_id_inquiries(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/vehicles/{id}/inquiries', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/automotive/vehicles/{id}/orders · operationId: automotive_post_vehicles_id_orders · public endpoint (no bearer token required) */
  async automotive_post_vehicles_id_orders(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/vehicles/{id}/orders', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/automotive/vehicles/{id}/report · operationId: automotive_post_vehicles_id_report · public endpoint (no bearer token required) */
  async automotive_post_vehicles_id_report(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/automotive/vehicles/{id}/report', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/automotive/vehicles/{slug} · operationId: automotive_get_vehicles_slug · public endpoint (no bearer token required) */
  async automotive_get_vehicles_slug(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/automotive/vehicles/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** GET /api/v1/b2b-accounts · operationId: b2bAccount_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_get_(): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts', { method: 'GET' });
  }

  /** POST /api/v1/b2b-accounts · operationId: b2bAccount_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts', { method: 'POST', body });
  }

  /** GET /api/v1/b2b-accounts/{id} · operationId: b2bAccount_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/b2b-accounts/{id} · operationId: b2bAccount_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/b2b-accounts/{id} · operationId: b2bAccount_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/b2b-accounts/{id}/approve · operationId: b2bAccount_post_id_approve · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_post_id_approve(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** PATCH /api/v1/b2b-accounts/{id}/credit-limit · operationId: b2bAccount_patch_id_credit_limit · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_patch_id_credit_limit(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/{id}/credit-limit', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/b2b-accounts/{id}/suspend · operationId: b2bAccount_post_id_suspend · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_post_id_suspend(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/{id}/suspend', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/b2b-accounts/owner/{ownerId} · operationId: b2bAccount_get_owner_ownerId · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_get_owner_ownerId(ownerId: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/owner/{ownerId}', { method: 'GET', pathParams: { ownerId } });
  }

  /** GET /api/v1/b2b-accounts/reg-number/{regNumber} · operationId: b2bAccount_get_reg_number_regNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bAccount_get_reg_number_regNumber(regNumber: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-accounts/reg-number/{regNumber}', { method: 'GET', pathParams: { regNumber } });
  }

  /** GET /api/v1/b2b-quotes · operationId: b2bQuote_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_(): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes', { method: 'GET' });
  }

  /** POST /api/v1/b2b-quotes · operationId: b2bQuote_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_post_(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes', { method: 'POST', body });
  }

  /** GET /api/v1/b2b-quotes/{id} · operationId: b2bQuote_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/b2b-quotes/{id} · operationId: b2bQuote_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_patch_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/b2b-quotes/{id} · operationId: b2bQuote_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_delete_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/b2b-quotes/{id}/accept · operationId: b2bQuote_post_id_accept · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_post_id_accept(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/{id}/accept', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/b2b-quotes/{id}/reject · operationId: b2bQuote_post_id_reject · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_post_id_reject(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/{id}/reject', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/b2b-quotes/{id}/send · operationId: b2bQuote_post_id_send · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_post_id_send(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/{id}/send', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/b2b-quotes/account/{accountId} · operationId: b2bQuote_get_account_accountId · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_account_accountId(accountId: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/account/{accountId}', { method: 'GET', pathParams: { accountId } });
  }

  /** GET /api/v1/b2b-quotes/expired · operationId: b2bQuote_get_expired · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_expired(): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/expired', { method: 'GET' });
  }

  /** GET /api/v1/b2b-quotes/needing-follow-up · operationId: b2bQuote_get_needing_follow_up · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_needing_follow_up(): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/needing-follow-up', { method: 'GET' });
  }

  /** GET /api/v1/b2b-quotes/number/{quoteNumber} · operationId: b2bQuote_get_number_quoteNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_number_quoteNumber(quoteNumber: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/number/{quoteNumber}', { method: 'GET', pathParams: { quoteNumber } });
  }

  /** GET /api/v1/b2b-quotes/vendor/{vendorId} · operationId: b2bQuote_get_vendor_vendorId · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2bQuote_get_vendor_vendorId(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/b2b-quotes/vendor/{vendorId}', { method: 'GET', pathParams: { vendorId } });
  }

  /** GET /api/v1/b2b/accounts · operationId: b2b_listAccts · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_listAccts(): Promise<unknown> {
    return this.client.request('/api/v1/b2b/accounts', { method: 'GET' });
  }

  /** POST /api/v1/b2b/accounts · operationId: b2b_createAcct · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_createAcct(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b/accounts', { method: 'POST', body });
  }

  /** POST /api/v1/b2b/accounts/{accountId}/purchase-orders · operationId: b2b_createPO · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_createPO(accountId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b/accounts/{accountId}/purchase-orders', { method: 'POST', pathParams: { accountId }, body });
  }

  /** PUT /api/v1/b2b/accounts/{id}/approve · operationId: b2b_approveAcct · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_approveAcct(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b/accounts/{id}/approve', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/b2b/purchase-orders · operationId: b2b_listPOs · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_listPOs(): Promise<unknown> {
    return this.client.request('/api/v1/b2b/purchase-orders', { method: 'GET' });
  }

  /** PUT /api/v1/b2b/purchase-orders/{id} · operationId: b2b_updatePO · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_updatePO(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b/purchase-orders/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/b2b/teams · operationId: b2b_listTeams · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_listTeams(): Promise<unknown> {
    return this.client.request('/api/v1/b2b/teams', { method: 'GET' });
  }

  /** POST /api/v1/b2b/teams · operationId: b2b_createTeam · requires bearer JWT (tenant scoping server-side via RLS) */
  async b2b_createTeam(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/b2b/teams', { method: 'POST', body });
  }

  /** POST /api/v1/backup/dr-plans · operationId: backupRecovery_createDrPlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async backupRecovery_createDrPlan(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/backup/dr-plans', { method: 'POST', body });
  }

  /** POST /api/v1/backup/failover · operationId: backupRecovery_failover · requires bearer JWT (tenant scoping server-side via RLS) */
  async backupRecovery_failover(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/backup/failover', { method: 'POST', body });
  }

  /** GET /api/v1/backup/ha-status · operationId: backupRecovery_listHa · requires bearer JWT (tenant scoping server-side via RLS) */
  async backupRecovery_listHa(): Promise<unknown> {
    return this.client.request('/api/v1/backup/ha-status', { method: 'GET' });
  }

  /** GET /api/v1/backup/records · operationId: backupRecovery_listBackups · requires bearer JWT (tenant scoping server-side via RLS) */
  async backupRecovery_listBackups(): Promise<unknown> {
    return this.client.request('/api/v1/backup/records', { method: 'GET' });
  }

  /** POST /api/v1/backup/records · operationId: backupRecovery_createBackup · requires bearer JWT (tenant scoping server-side via RLS) */
  async backupRecovery_createBackup(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/backup/records', { method: 'POST', body });
  }

  /** POST /api/v1/backup/records/{id}/test-restore · operationId: backupRecovery_testRestore · requires bearer JWT (tenant scoping server-side via RLS) */
  async backupRecovery_testRestore(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/backup/records/{id}/test-restore', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_getPolicy · public endpoint (no bearer token required) */
  async barcodeStudio_getPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/admin/policy', { method: 'GET' });
  }

  /** PUT /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_putPolicy · public endpoint (no bearer token required) */
  async barcodeStudio_putPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/admin/policy', { method: 'PUT', body });
  }

  /** POST /api/v1/barcode-studio/barcodes/generate · operationId: barcodeStudio_generateBarcodeHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_generateBarcodeHandler(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/barcodes/generate', { method: 'POST', body });
  }

  /** POST /api/v1/barcode-studio/barcodes/validate · operationId: barcodeStudio_validateBarcode · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_validateBarcode(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/barcodes/validate', { method: 'POST', body });
  }

  /** GET /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_listBulkJobsHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_listBulkJobsHandler(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/bulk/jobs', { method: 'GET' });
  }

  /** POST /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_createBulkJob · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_createBulkJob(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/bulk/jobs', { method: 'POST', body });
  }

  /** GET /api/v1/barcode-studio/bulk/jobs/{id} · operationId: barcodeStudio_getBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_getBulkJobHandler(id: string): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/bulk/jobs/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/barcode-studio/bulk/jobs/{id}/process · operationId: barcodeStudio_processBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_processBulkJobHandler(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/bulk/jobs/{id}/process', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/barcode-studio/bulk/preview · operationId: barcodeStudio_bulkPreview · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_bulkPreview(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/bulk/preview', { method: 'POST', body });
  }

  /** POST /api/v1/barcode-studio/business-cards/render · operationId: barcodeStudio_renderBusinessCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_renderBusinessCard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/business-cards/render', { method: 'POST', body });
  }

  /** GET /api/v1/barcode-studio/history · operationId: barcodeStudio_history · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_history(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/history', { method: 'GET' });
  }

  /** POST /api/v1/barcode-studio/labels/render · operationId: barcodeStudio_renderLabel · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_renderLabel(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/labels/render', { method: 'POST', body });
  }

  /** GET /api/v1/barcode-studio/profile · operationId: barcodeStudio_studioProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_studioProfile(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/profile', { method: 'GET' });
  }

  /** POST /api/v1/barcode-studio/qr/generate · operationId: barcodeStudio_generateQrHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_generateQrHandler(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/qr/generate', { method: 'POST', body });
  }

  /** POST /api/v1/barcode-studio/shipping/label · operationId: barcodeStudio_createShippingLabel · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_createShippingLabel(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/shipping/label', { method: 'POST', body });
  }

  /** GET /api/v1/barcode-studio/shipping/orders · operationId: barcodeStudio_shippingOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_shippingOrders(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/shipping/orders', { method: 'GET' });
  }

  /** GET /api/v1/barcode-studio/symbologies · operationId: barcodeStudio_symbologies · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_symbologies(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/symbologies', { method: 'GET' });
  }

  /** GET /api/v1/barcode-studio/templates · operationId: barcodeStudio_templates · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_templates(): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/templates', { method: 'GET' });
  }

  /** POST /api/v1/barcode-studio/templates · operationId: barcodeStudio_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_createTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/templates', { method: 'POST', body });
  }

  /** DELETE /api/v1/barcode-studio/templates/{id} · operationId: barcodeStudio_deleteTemplateHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async barcodeStudio_deleteTemplateHandler(id: string): Promise<unknown> {
    return this.client.request('/api/v1/barcode-studio/templates/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/bi/executive-summary · operationId: biReporting_executiveSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_executiveSummary(): Promise<unknown> {
    return this.client.request('/api/v1/bi/executive-summary', { method: 'GET' });
  }

  /** POST /api/v1/bi/marketplace-health · operationId: biReporting_marketplaceHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_marketplaceHealth(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/bi/marketplace-health', { method: 'POST', body });
  }

  /** GET /api/v1/bi/reports · operationId: biReporting_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_listReports(): Promise<unknown> {
    return this.client.request('/api/v1/bi/reports', { method: 'GET' });
  }

  /** POST /api/v1/bi/reports · operationId: biReporting_createReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_createReport(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/bi/reports', { method: 'POST', body });
  }

  /** GET /api/v1/bi/revenue-forecast · operationId: biReporting_revenueForecast · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_revenueForecast(): Promise<unknown> {
    return this.client.request('/api/v1/bi/revenue-forecast', { method: 'GET' });
  }

  /** GET /api/v1/bi/scheduled · operationId: biReporting_scheduledReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_scheduledReports(): Promise<unknown> {
    return this.client.request('/api/v1/bi/scheduled', { method: 'GET' });
  }

  /** POST /api/v1/bi/scheduled · operationId: biReporting_createScheduled · requires bearer JWT (tenant scoping server-side via RLS) */
  async biReporting_createScheduled(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/bi/scheduled', { method: 'POST', body });
  }

  /** POST /api/v1/blog/admin/media · operationId: blog_uploadCoverImage · requires bearer JWT (tenant scoping server-side via RLS) */
  async blog_uploadCoverImage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/blog/admin/media', { method: 'POST', body });
  }

  /** GET /api/v1/blog/admin/posts · operationId: blog_adminListPosts · requires bearer JWT (tenant scoping server-side via RLS) */
  async blog_adminListPosts(): Promise<unknown> {
    return this.client.request('/api/v1/blog/admin/posts', { method: 'GET' });
  }

  /** GET /api/v1/blog/admin/posts/{slug} · operationId: blog_adminGetPost · requires bearer JWT (tenant scoping server-side via RLS) */
  async blog_adminGetPost(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/blog/admin/posts/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** GET /api/v1/blog/categories · operationId: blog_listCategories · public endpoint (no bearer token required) */
  async blog_listCategories(): Promise<unknown> {
    return this.client.request('/api/v1/blog/categories', { method: 'GET' });
  }

  /** POST /api/v1/blog/categories · operationId: blog_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async blog_createCategory(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/blog/categories', { method: 'POST', body });
  }

  /** GET /api/v1/blog/posts · operationId: blog_listPosts · public endpoint (no bearer token required) */
  async blog_listPosts(): Promise<unknown> {
    return this.client.request('/api/v1/blog/posts', { method: 'GET' });
  }

  /** POST /api/v1/blog/posts · operationId: blog_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
  async blog_createPost(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/blog/posts', { method: 'POST', body });
  }

  /** GET /api/v1/blog/posts/{slug} · operationId: blog_getPost · public endpoint (no bearer token required) */
  async blog_getPost(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/blog/posts/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** PUT /api/v1/blog/posts/{slug} · operationId: blog_updatePost · requires bearer JWT (tenant scoping server-side via RLS) */
  async blog_updatePost(slug: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/blog/posts/{slug}', { method: 'PUT', pathParams: { slug }, body });
  }

  /** GET /api/v1/builder/catalog · operationId: visualBuilder_vendorCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_vendorCatalog(): Promise<unknown> {
    return this.client.request('/api/v1/builder/catalog', { method: 'GET' });
  }

  /** GET /api/v1/builder/chrome · operationId: visualBuilder_renderChrome · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_renderChrome(): Promise<unknown> {
    return this.client.request('/api/v1/builder/chrome', { method: 'GET' });
  }

  /** GET /api/v1/builder/components · operationId: visualBuilder_listComponents · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listComponents(): Promise<unknown> {
    return this.client.request('/api/v1/builder/components', { method: 'GET' });
  }

  /** PUT /api/v1/builder/components · operationId: visualBuilder_saveComponent · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_saveComponent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/components', { method: 'PUT', body });
  }

  /** DELETE /api/v1/builder/components/{id} · operationId: visualBuilder_deleteComponent · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_deleteComponent(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/components/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/builder/documents · operationId: visualBuilder_listDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listDocuments(): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents', { method: 'GET' });
  }

  /** POST /api/v1/builder/documents · operationId: visualBuilder_createDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_createDocument(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents', { method: 'POST', body });
  }

  /** GET /api/v1/builder/documents/{id} · operationId: visualBuilder_getDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_getDocument(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/builder/documents/{id} · operationId: visualBuilder_saveDraft · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_saveDraft(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** DELETE /api/v1/builder/documents/{id} · operationId: visualBuilder_deleteDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_deleteDocument(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/builder/documents/{id}/export · operationId: visualBuilder_exportDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_exportDocument(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/export', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/builder/documents/{id}/preview · operationId: visualBuilder_previewDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_previewDocument(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/preview', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/builder/documents/{id}/publish · operationId: visualBuilder_publishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_publishDocument(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/publish', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/builder/documents/{id}/unpublish · operationId: visualBuilder_unpublishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_unpublishDocument(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/unpublish', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/builder/documents/{id}/validate · operationId: visualBuilder_validateDraft · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_validateDraft(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/validate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/builder/documents/{id}/versions · operationId: visualBuilder_listVersions · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listVersions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/versions', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/builder/documents/{id}/versions/{versionId}/restore · operationId: visualBuilder_restoreVersion · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_restoreVersion(id: string, versionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/{id}/versions/{versionId}/restore', { method: 'POST', pathParams: { id, versionId }, body });
  }

  /** POST /api/v1/builder/documents/import · operationId: visualBuilder_importDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_importDocument(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/documents/import', { method: 'POST', body });
  }

  /** GET /api/v1/builder/experiments · operationId: visualBuilder_listExperiments · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listExperiments(): Promise<unknown> {
    return this.client.request('/api/v1/builder/experiments', { method: 'GET' });
  }

  /** POST /api/v1/builder/experiments · operationId: visualBuilder_createExperiment · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_createExperiment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/experiments', { method: 'POST', body });
  }

  /** PATCH /api/v1/builder/experiments/{id} · operationId: visualBuilder_setExperimentStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_setExperimentStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/experiments/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/builder/experiments/{id}/convert · operationId: visualBuilder_recordConversion · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_recordConversion(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/experiments/{id}/convert', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/builder/forms · operationId: visualBuilder_listForms · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listForms(): Promise<unknown> {
    return this.client.request('/api/v1/builder/forms', { method: 'GET' });
  }

  /** PUT /api/v1/builder/forms · operationId: visualBuilder_saveForm · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_saveForm(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/forms', { method: 'PUT', body });
  }

  /** GET /api/v1/builder/forms/{id}/submissions · operationId: visualBuilder_formSubmissions · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_formSubmissions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/forms/{id}/submissions', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/builder/forms/{id}/submit · operationId: visualBuilder_submitPublicForm · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_submitPublicForm(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/forms/{id}/submit', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/builder/media · operationId: visualBuilder_listMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listMedia(): Promise<unknown> {
    return this.client.request('/api/v1/builder/media', { method: 'GET' });
  }

  /** POST /api/v1/builder/media · operationId: visualBuilder_uploadMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_uploadMedia(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/media', { method: 'POST', body });
  }

  /** PATCH /api/v1/builder/media/{id} · operationId: visualBuilder_updateMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_updateMedia(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/media/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/builder/media/{id} · operationId: visualBuilder_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_deleteMedia(id: string): Promise<unknown> {
    return this.client.request('/api/v1/builder/media/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/builder/media/folders · operationId: visualBuilder_listMediaFolders · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listMediaFolders(): Promise<unknown> {
    return this.client.request('/api/v1/builder/media/folders', { method: 'GET' });
  }

  /** POST /api/v1/builder/newsletter/subscribe · operationId: visualBuilder_subscribeNewsletter · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_subscribeNewsletter(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/newsletter/subscribe', { method: 'POST', body });
  }

  /** GET /api/v1/builder/popups · operationId: visualBuilder_listPopups · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_listPopups(): Promise<unknown> {
    return this.client.request('/api/v1/builder/popups', { method: 'GET' });
  }

  /** GET /api/v1/builder/render · operationId: visualBuilder_renderPublished · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_renderPublished(): Promise<unknown> {
    return this.client.request('/api/v1/builder/render', { method: 'GET' });
  }

  /** GET /api/v1/builder/theme · operationId: visualBuilder_getTheme · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_getTheme(): Promise<unknown> {
    return this.client.request('/api/v1/builder/theme', { method: 'GET' });
  }

  /** PUT /api/v1/builder/theme · operationId: visualBuilder_saveTheme · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_saveTheme(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/builder/theme', { method: 'PUT', body });
  }

  /** GET /api/v1/builder/widgets · operationId: visualBuilder_widgetCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async visualBuilder_widgetCatalog(): Promise<unknown> {
    return this.client.request('/api/v1/builder/widgets', { method: 'GET' });
  }

  /** GET /api/v1/bundles · operationId: bundle_listBundles · public endpoint (no bearer token required) */
  async bundle_listBundles(): Promise<unknown> {
    return this.client.request('/api/v1/bundles', { method: 'GET' });
  }

  /** POST /api/v1/bundles · operationId: bundle_createBundle · requires bearer JWT (tenant scoping server-side via RLS) */
  async bundle_createBundle(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/bundles', { method: 'POST', body });
  }

  /** GET /api/v1/business-rules/rules · operationId: businessRule_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessRule_listRules(): Promise<unknown> {
    return this.client.request('/api/v1/business-rules/rules', { method: 'GET' });
  }

  /** POST /api/v1/business-rules/rules · operationId: businessRule_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessRule_createRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/business-rules/rules', { method: 'POST', body });
  }

  /** POST /api/v1/business-rules/rules/{id}/execute · operationId: businessRule_executeRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessRule_executeRule(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/business-rules/rules/{id}/execute', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/calendar/availability · operationId: schedulingCalendar_listAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_listAvailability(): Promise<unknown> {
    return this.client.request('/api/v1/calendar/availability', { method: 'GET' });
  }

  /** POST /api/v1/calendar/availability · operationId: schedulingCalendar_createAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_createAvailability(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/calendar/availability', { method: 'POST', body });
  }

  /** POST /api/v1/calendar/recurring · operationId: schedulingCalendar_addRecurring · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_addRecurring(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/calendar/recurring', { method: 'POST', body });
  }

  /** GET /api/v1/calendar/resources · operationId: schedulingCalendar_listResources · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_listResources(): Promise<unknown> {
    return this.client.request('/api/v1/calendar/resources', { method: 'GET' });
  }

  /** POST /api/v1/calendar/resources · operationId: schedulingCalendar_createResource · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_createResource(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/calendar/resources', { method: 'POST', body });
  }

  /** GET /api/v1/calendar/syncs · operationId: schedulingCalendar_listSyncs · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_listSyncs(): Promise<unknown> {
    return this.client.request('/api/v1/calendar/syncs', { method: 'GET' });
  }

  /** POST /api/v1/calendar/syncs · operationId: schedulingCalendar_createSync · requires bearer JWT (tenant scoping server-side via RLS) */
  async schedulingCalendar_createSync(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/calendar/syncs', { method: 'POST', body });
  }

  /** GET /api/v1/campaigns · operationId: campaign_listCampaigns · requires bearer JWT (tenant scoping server-side via RLS) */
  async campaign_listCampaigns(): Promise<unknown> {
    return this.client.request('/api/v1/campaigns', { method: 'GET' });
  }

  /** POST /api/v1/campaigns · operationId: campaign_createCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
  async campaign_createCampaign(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/campaigns', { method: 'POST', body });
  }

  /** GET /api/v1/campaigns/{id}/analytics · operationId: campaign_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async campaign_analytics(id: string): Promise<unknown> {
    return this.client.request('/api/v1/campaigns/{id}/analytics', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/campaigns/{id}/send · operationId: campaign_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
  async campaign_sendCampaign(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/campaigns/{id}/send', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/catalog/approval/{productId}/admin · operationId: catalog_adminApprove · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_adminApprove(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/approval/{productId}/admin', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/catalog/approval/{productId}/history · operationId: catalog_statusHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_statusHistory(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/approval/{productId}/history', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/catalog/approval/{productId}/transition · operationId: catalog_transitionStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_transitionStatus(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/approval/{productId}/transition', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/catalog/approval/pending · operationId: catalog_pendingReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_pendingReview(): Promise<unknown> {
    return this.client.request('/api/v1/catalog/approval/pending', { method: 'GET' });
  }

  /** GET /api/v1/catalog/brands · operationId: catalog_listBrands · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_listBrands(): Promise<unknown> {
    return this.client.request('/api/v1/catalog/brands', { method: 'GET' });
  }

  /** POST /api/v1/catalog/brands · operationId: catalog_createBrand · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_createBrand(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/brands', { method: 'POST', body });
  }

  /** GET /api/v1/catalog/brands/{id} · operationId: catalog_getBrand · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_getBrand(id: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/brands/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/catalog/brands/{id} · operationId: catalog_updateBrand · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_updateBrand(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/brands/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** DELETE /api/v1/catalog/brands/{id} · operationId: catalog_deleteBrand · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_deleteBrand(id: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/brands/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/catalog/collections · operationId: catalog_listCollections · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_listCollections(): Promise<unknown> {
    return this.client.request('/api/v1/catalog/collections', { method: 'GET' });
  }

  /** POST /api/v1/catalog/collections · operationId: catalog_createCollection · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_createCollection(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/collections', { method: 'POST', body });
  }

  /** GET /api/v1/catalog/inventory/{productId} · operationId: catalog_getInventory · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_getInventory(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/inventory/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/catalog/inventory/{productId}/adjust · operationId: catalog_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_adjustInventory(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/inventory/{productId}/adjust', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/catalog/media/{productId} · operationId: catalog_listMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_listMedia(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/media/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/catalog/media/{productId} · operationId: catalog_addMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_addMedia(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/media/{productId}', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/catalog/pricing/{productId} · operationId: catalog_listPricingRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_listPricingRules(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/pricing/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/catalog/pricing/{productId}/final · operationId: catalog_finalPrice · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_finalPrice(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/pricing/{productId}/final', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/catalog/pricing/{productId}/rules · operationId: catalog_createPricingRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_createPricingRule(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/pricing/{productId}/rules', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/catalog/seo/{productId} · operationId: catalog_getSeo · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_getSeo(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/catalog/seo/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** PUT /api/v1/catalog/seo/{productId} · operationId: catalog_updateSeo · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_updateSeo(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/seo/{productId}', { method: 'PUT', pathParams: { productId }, body });
  }

  /** GET /api/v1/catalog/tags · operationId: catalog_listTags · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_listTags(): Promise<unknown> {
    return this.client.request('/api/v1/catalog/tags', { method: 'GET' });
  }

  /** POST /api/v1/catalog/tags · operationId: catalog_createTag · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_createTag(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/catalog/tags', { method: 'POST', body });
  }

  /** GET /api/v1/catalog/tags/trending · operationId: catalog_trendingTags · requires bearer JWT (tenant scoping server-side via RLS) */
  async catalog_trendingTags(): Promise<unknown> {
    return this.client.request('/api/v1/catalog/tags/trending', { method: 'GET' });
  }

  /** GET /api/v1/certifications/certifications · operationId: certificationFramework_listCertifications · requires bearer JWT (tenant scoping server-side via RLS) */
  async certificationFramework_listCertifications(): Promise<unknown> {
    return this.client.request('/api/v1/certifications/certifications', { method: 'GET' });
  }

  /** POST /api/v1/certifications/certifications · operationId: certificationFramework_createCertification · requires bearer JWT (tenant scoping server-side via RLS) */
  async certificationFramework_createCertification(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/certifications/certifications', { method: 'POST', body });
  }

  /** POST /api/v1/certifications/certifications/{id}/certify · operationId: certificationFramework_certify · requires bearer JWT (tenant scoping server-side via RLS) */
  async certificationFramework_certify(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/certifications/certifications/{id}/certify', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/certifications/certifications/{id}/checklist · operationId: certificationFramework_listChecklist · requires bearer JWT (tenant scoping server-side via RLS) */
  async certificationFramework_listChecklist(id: string): Promise<unknown> {
    return this.client.request('/api/v1/certifications/certifications/{id}/checklist', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/certifications/checklist-items · operationId: certificationFramework_addChecklistItem · requires bearer JWT (tenant scoping server-side via RLS) */
  async certificationFramework_addChecklistItem(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/certifications/checklist-items', { method: 'POST', body });
  }

  /** GET /api/v1/chat/admin/flagged · operationId: chat_adminListFlagged · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_adminListFlagged(): Promise<unknown> {
    return this.client.request('/api/v1/chat/admin/flagged', { method: 'GET' });
  }

  /** POST /api/v1/chat/admin/messages/{id}/hide · operationId: chat_adminHideMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_adminHideMessage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/admin/messages/{id}/hide', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/chat/conversations · operationId: chat_listMyConversations · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_listMyConversations(): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations', { method: 'GET' });
  }

  /** GET /api/v1/chat/conversations/{id} · operationId: chat_getConversation · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_getConversation(id: string): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/chat/conversations/{id}/messages · operationId: chat_listMessages · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_listMessages(id: string): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations/{id}/messages', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/chat/conversations/{id}/messages · operationId: chat_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_sendMessage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations/{id}/messages', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/chat/conversations/{id}/read · operationId: chat_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_markRead(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations/{id}/read', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/chat/conversations/direct · operationId: chat_createDirectConversation · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_createDirectConversation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations/direct', { method: 'POST', body });
  }

  /** POST /api/v1/chat/conversations/support · operationId: chat_createSupportConversation · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_createSupportConversation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/conversations/support', { method: 'POST', body });
  }

  /** POST /api/v1/chat/messages/{id}/flag · operationId: chat_flagMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_flagMessage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/messages/{id}/flag', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/chat/upload · operationId: chat_uploadAttachment · requires bearer JWT (tenant scoping server-side via RLS) */
  async chat_uploadAttachment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/chat/upload', { method: 'POST', body });
  }

  /** POST /api/v1/cms/ab-tests · operationId: cms_createAbTest · requires bearer JWT (tenant scoping server-side via RLS) */
  async cms_createAbTest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/cms/ab-tests', { method: 'POST', body });
  }

  /** GET /api/v1/cms/faq · operationId: cms_listFaq · requires bearer JWT (tenant scoping server-side via RLS) */
  async cms_listFaq(): Promise<unknown> {
    return this.client.request('/api/v1/cms/faq', { method: 'GET' });
  }

  /** POST /api/v1/cms/faq · operationId: cms_createFaq · requires bearer JWT (tenant scoping server-side via RLS) */
  async cms_createFaq(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/cms/faq', { method: 'POST', body });
  }

  /** GET /api/v1/cms/landing-pages · operationId: cms_listLanding · requires bearer JWT (tenant scoping server-side via RLS) */
  async cms_listLanding(): Promise<unknown> {
    return this.client.request('/api/v1/cms/landing-pages', { method: 'GET' });
  }

  /** POST /api/v1/cms/landing-pages · operationId: cms_createLanding · requires bearer JWT (tenant scoping server-side via RLS) */
  async cms_createLanding(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/cms/landing-pages', { method: 'POST', body });
  }

  /** POST /api/v1/cms/landing-pages/{id}/publish · operationId: cms_publishLanding · requires bearer JWT (tenant scoping server-side via RLS) */
  async cms_publishLanding(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/cms/landing-pages/{id}/publish', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/collaboration/members · operationId: collaboration_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_addMember(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/members', { method: 'POST', body });
  }

  /** POST /api/v1/collaboration/messages · operationId: collaboration_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_sendMessage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/messages', { method: 'POST', body });
  }

  /** POST /api/v1/collaboration/notes · operationId: collaboration_addNote · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_addNote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/notes', { method: 'POST', body });
  }

  /** POST /api/v1/collaboration/sessions · operationId: collaboration_openSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_openSession(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/sessions', { method: 'POST', body });
  }

  /** GET /api/v1/collaboration/sessions/{sessionId}/messages · operationId: collaboration_listMessages · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_listMessages(sessionId: string): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/sessions/{sessionId}/messages', { method: 'GET', pathParams: { sessionId } });
  }

  /** POST /api/v1/collaboration/whiteboards · operationId: collaboration_createWhiteboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_createWhiteboard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/whiteboards', { method: 'POST', body });
  }

  /** GET /api/v1/collaboration/workspaces · operationId: collaboration_listWorkspaces · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_listWorkspaces(): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/workspaces', { method: 'GET' });
  }

  /** POST /api/v1/collaboration/workspaces · operationId: collaboration_createWorkspace · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_createWorkspace(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/workspaces', { method: 'POST', body });
  }

  /** GET /api/v1/collaboration/workspaces/{workspaceId}/members · operationId: collaboration_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
  async collaboration_listMembers(workspaceId: string): Promise<unknown> {
    return this.client.request('/api/v1/collaboration/workspaces/{workspaceId}/members', { method: 'GET', pathParams: { workspaceId } });
  }

  /** GET /api/v1/command-center/commands · operationId: commandCenter_listExecutions · requires bearer JWT (tenant scoping server-side via RLS) */
  async commandCenter_listExecutions(): Promise<unknown> {
    return this.client.request('/api/v1/command-center/commands', { method: 'GET' });
  }

  /** POST /api/v1/command-center/commands · operationId: commandCenter_executeCommand · requires bearer JWT (tenant scoping server-side via RLS) */
  async commandCenter_executeCommand(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/command-center/commands', { method: 'POST', body });
  }

  /** GET /api/v1/command-center/dashboards/{dashboardId}/widgets · operationId: commandCenter_listWidgets · requires bearer JWT (tenant scoping server-side via RLS) */
  async commandCenter_listWidgets(dashboardId: string): Promise<unknown> {
    return this.client.request('/api/v1/command-center/dashboards/{dashboardId}/widgets', { method: 'GET', pathParams: { dashboardId } });
  }

  /** POST /api/v1/command-center/widgets · operationId: commandCenter_addWidget · requires bearer JWT (tenant scoping server-side via RLS) */
  async commandCenter_addWidget(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/command-center/widgets', { method: 'POST', body });
  }

  /** GET /api/v1/commerce-engine/capabilities · operationId: unifiedCommerceEngine_listCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_listCapabilities(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/capabilities', { method: 'GET' });
  }

  /** GET /api/v1/commerce-engine/capabilities/{type} · operationId: unifiedCommerceEngine_capabilityForType · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_capabilityForType(type: string): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/capabilities/{type}', { method: 'GET', pathParams: { type } });
  }

  /** POST /api/v1/commerce-engine/capabilities/seed · operationId: unifiedCommerceEngine_seedCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_seedCapabilities(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/capabilities/seed', { method: 'POST', body });
  }

  /** GET /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_listInsights · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_listInsights(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/insights', { method: 'GET' });
  }

  /** POST /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_recordInsight · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_recordInsight(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/insights', { method: 'POST', body });
  }

  /** GET /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_listVendorConfigs · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_listVendorConfigs(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/vendor-configs', { method: 'GET' });
  }

  /** POST /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_upsertVendorConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedCommerceEngine_upsertVendorConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-engine/vendor-configs', { method: 'POST', body });
  }

  /** GET /api/v1/commerce-os/agents · operationId: commerceOS_listAgents · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_listAgents(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/agents', { method: 'GET' });
  }

  /** POST /api/v1/commerce-os/agents · operationId: commerceOS_registerAgent · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_registerAgent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/agents', { method: 'POST', body });
  }

  /** PUT /api/v1/commerce-os/agents/{id}/activate · operationId: commerceOS_activateAgent · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_activateAgent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/agents/{id}/activate', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/commerce-os/agents/tasks · operationId: commerceOS_listTasks · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_listTasks(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/agents/tasks', { method: 'GET' });
  }

  /** POST /api/v1/commerce-os/agents/tasks · operationId: commerceOS_dispatchTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_dispatchTask(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/agents/tasks', { method: 'POST', body });
  }

  /** PUT /api/v1/commerce-os/agents/tasks/{id}/complete · operationId: commerceOS_completeTask · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_completeTask(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/agents/tasks/{id}/complete', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/commerce-os/alerts · operationId: commerceOS_listAlerts · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_listAlerts(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/alerts', { method: 'GET' });
  }

  /** POST /api/v1/commerce-os/alerts · operationId: commerceOS_createAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_createAlert(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/alerts', { method: 'POST', body });
  }

  /** PUT /api/v1/commerce-os/alerts/{id}/acknowledge · operationId: commerceOS_acknowledgeAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_acknowledgeAlert(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/alerts/{id}/acknowledge', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/commerce-os/alerts/{id}/resolve · operationId: commerceOS_resolveAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_resolveAlert(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/alerts/{id}/resolve', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/commerce-os/contracts · operationId: commerceOS_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_listContracts(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/contracts', { method: 'GET' });
  }

  /** POST /api/v1/commerce-os/contracts · operationId: commerceOS_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_createContract(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/contracts', { method: 'POST', body });
  }

  /** PUT /api/v1/commerce-os/contracts/{id}/execute · operationId: commerceOS_executeContract · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_executeContract(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/contracts/{id}/execute', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/commerce-os/dashboards · operationId: commerceOS_listDashboards · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_listDashboards(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/dashboards', { method: 'GET' });
  }

  /** POST /api/v1/commerce-os/dashboards · operationId: commerceOS_createDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_createDashboard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/dashboards', { method: 'POST', body });
  }

  /** GET /api/v1/commerce-os/identities · operationId: commerceOS_listIdentities · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_listIdentities(): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/identities', { method: 'GET' });
  }

  /** POST /api/v1/commerce-os/identities · operationId: commerceOS_createIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_createIdentity(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/identities', { method: 'POST', body });
  }

  /** POST /api/v1/commerce-os/identities/{id}/credentials · operationId: commerceOS_addCredential · requires bearer JWT (tenant scoping server-side via RLS) */
  async commerceOS_addCredential(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commerce-os/identities/{id}/credentials', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/commissions/admin/records · operationId: commission_adminList · requires bearer JWT (tenant scoping server-side via RLS) */
  async commission_adminList(): Promise<unknown> {
    return this.client.request('/api/v1/commissions/admin/records', { method: 'GET' });
  }

  /** POST /api/v1/commissions/resolve · operationId: commission_resolveRate · requires bearer JWT (tenant scoping server-side via RLS) */
  async commission_resolveRate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commissions/resolve', { method: 'POST', body });
  }

  /** GET /api/v1/commissions/rules · operationId: commission_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async commission_listRules(): Promise<unknown> {
    return this.client.request('/api/v1/commissions/rules', { method: 'GET' });
  }

  /** POST /api/v1/commissions/rules · operationId: commission_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async commission_createRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commissions/rules', { method: 'POST', body });
  }

  /** PUT /api/v1/commissions/rules/{id} · operationId: commission_updateRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async commission_updateRule(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/commissions/rules/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/commissions/vendor/summary · operationId: commission_vendorSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async commission_vendorSummary(): Promise<unknown> {
    return this.client.request('/api/v1/commissions/vendor/summary', { method: 'GET' });
  }

  /** POST /api/v1/communities/{productId}/join · operationId: community_join · requires bearer JWT (tenant scoping server-side via RLS) */
  async community_join(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/communities/{productId}/join', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/communities/{productId}/members · operationId: community_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
  async community_listMembers(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/communities/{productId}/members', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/communities/{productId}/moderate · operationId: community_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
  async community_moderate(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/communities/{productId}/moderate', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/communities/{productId}/posts · operationId: community_listPosts · requires bearer JWT (tenant scoping server-side via RLS) */
  async community_listPosts(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/communities/{productId}/posts', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/communities/{productId}/posts · operationId: community_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
  async community_createPost(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/communities/{productId}/posts', { method: 'POST', pathParams: { productId }, body });
  }

  /** POST /api/v1/community-platform/events · operationId: communityPlatform_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async communityPlatform_createEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/community-platform/events', { method: 'POST', body });
  }

  /** POST /api/v1/community-platform/groups · operationId: communityPlatform_createGroup · requires bearer JWT (tenant scoping server-side via RLS) */
  async communityPlatform_createGroup(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/community-platform/groups', { method: 'POST', body });
  }

  /** POST /api/v1/consent-center/consent-versions · operationId: consentPrivacy_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
  async consentPrivacy_createVersion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/consent-center/consent-versions', { method: 'POST', body });
  }

  /** GET /api/v1/consent-center/consents · operationId: consentPrivacy_listConsents · requires bearer JWT (tenant scoping server-side via RLS) */
  async consentPrivacy_listConsents(): Promise<unknown> {
    return this.client.request('/api/v1/consent-center/consents', { method: 'GET' });
  }

  /** POST /api/v1/consent-center/consents · operationId: consentPrivacy_setConsent · requires bearer JWT (tenant scoping server-side via RLS) */
  async consentPrivacy_setConsent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/consent-center/consents', { method: 'POST', body });
  }

  /** GET /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_listRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async consentPrivacy_listRequests(): Promise<unknown> {
    return this.client.request('/api/v1/consent-center/privacy-requests', { method: 'GET' });
  }

  /** POST /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async consentPrivacy_createRequest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/consent-center/privacy-requests', { method: 'POST', body });
  }

  /** GET /api/v1/content-intelligence/assets · operationId: contentIntelligence_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_listAssets(): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/assets', { method: 'GET' });
  }

  /** POST /api/v1/content-intelligence/assets · operationId: contentIntelligence_registerAsset · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_registerAsset(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/assets', { method: 'POST', body });
  }

  /** GET /api/v1/content-intelligence/assets/{assetId}/tags · operationId: contentIntelligence_listTags · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_listTags(assetId: string): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/assets/{assetId}/tags', { method: 'GET', pathParams: { assetId } });
  }

  /** POST /api/v1/content-intelligence/classifications · operationId: contentIntelligence_classifyAsset · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_classifyAsset(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/classifications', { method: 'POST', body });
  }

  /** POST /api/v1/content-intelligence/tags · operationId: contentIntelligence_tagAsset · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_tagAsset(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/tags', { method: 'POST', body });
  }

  /** GET /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_listTranscodes · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_listTranscodes(): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/transcode-jobs', { method: 'GET' });
  }

  /** POST /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_createTranscode · requires bearer JWT (tenant scoping server-side via RLS) */
  async contentIntelligence_createTranscode(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/content-intelligence/transcode-jobs', { method: 'POST', body });
  }

  /** POST /api/v1/contracts-clm/approvals · operationId: contractLifecycle_addApproval · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_addApproval(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/approvals', { method: 'POST', body });
  }

  /** POST /api/v1/contracts-clm/clauses · operationId: contractLifecycle_addClause · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_addClause(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/clauses', { method: 'POST', body });
  }

  /** GET /api/v1/contracts-clm/contracts/{contractId}/approvals · operationId: contractLifecycle_listApprovals · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_listApprovals(contractId: string): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/contracts/{contractId}/approvals', { method: 'GET', pathParams: { contractId } });
  }

  /** GET /api/v1/contracts-clm/contracts/{contractId}/clauses · operationId: contractLifecycle_listClauses · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_listClauses(contractId: string): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/contracts/{contractId}/clauses', { method: 'GET', pathParams: { contractId } });
  }

  /** GET /api/v1/contracts-clm/contracts/{contractId}/obligations · operationId: contractLifecycle_listObligations · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_listObligations(contractId: string): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/contracts/{contractId}/obligations', { method: 'GET', pathParams: { contractId } });
  }

  /** POST /api/v1/contracts-clm/obligations · operationId: contractLifecycle_addObligation · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_addObligation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/obligations', { method: 'POST', body });
  }

  /** GET /api/v1/contracts-clm/renewals · operationId: contractLifecycle_listRenewals · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_listRenewals(): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/renewals', { method: 'GET' });
  }

  /** POST /api/v1/contracts-clm/renewals · operationId: contractLifecycle_scheduleRenewal · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_scheduleRenewal(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/renewals', { method: 'POST', body });
  }

  /** POST /api/v1/contracts-clm/versions · operationId: contractLifecycle_versionContract · requires bearer JWT (tenant scoping server-side via RLS) */
  async contractLifecycle_versionContract(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/contracts-clm/versions', { method: 'POST', body });
  }

  /** GET /api/v1/coupons · operationId: coupon_listCoupons · requires bearer JWT (tenant scoping server-side via RLS) */
  async coupon_listCoupons(): Promise<unknown> {
    return this.client.request('/api/v1/coupons', { method: 'GET' });
  }

  /** POST /api/v1/coupons · operationId: coupon_createCoupon · requires bearer JWT (tenant scoping server-side via RLS) */
  async coupon_createCoupon(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/coupons', { method: 'POST', body });
  }

  /** POST /api/v1/coupons/validate · operationId: coupon_validateCoupon · requires bearer JWT (tenant scoping server-side via RLS) */
  async coupon_validateCoupon(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/coupons/validate', { method: 'POST', body });
  }

  /** GET /api/v1/courses/{productId}/chapters · operationId: course_listChapters · requires bearer JWT (tenant scoping server-side via RLS) */
  async course_listChapters(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/courses/{productId}/chapters', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/courses/{productId}/chapters · operationId: course_createChapter · requires bearer JWT (tenant scoping server-side via RLS) */
  async course_createChapter(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/courses/{productId}/chapters', { method: 'POST', pathParams: { productId }, body });
  }

  /** POST /api/v1/courses/{productId}/enroll · operationId: course_enroll · requires bearer JWT (tenant scoping server-side via RLS) */
  async course_enroll(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/courses/{productId}/enroll', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/courses/{productId}/enrollment · operationId: course_getEnrollment · requires bearer JWT (tenant scoping server-side via RLS) */
  async course_getEnrollment(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/courses/{productId}/enrollment', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/courses/{productId}/lessons · operationId: course_createLesson · requires bearer JWT (tenant scoping server-side via RLS) */
  async course_createLesson(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/courses/{productId}/lessons', { method: 'POST', pathParams: { productId }, body });
  }

  /** POST /api/v1/courses/{productId}/progress · operationId: course_updateProgress · requires bearer JWT (tenant scoping server-side via RLS) */
  async course_updateProgress(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/courses/{productId}/progress', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/creator/digital · operationId: creator_listMyDigital · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_listMyDigital(): Promise<unknown> {
    return this.client.request('/api/v1/creator/digital', { method: 'GET' });
  }

  /** POST /api/v1/creator/digital · operationId: creator_createDigital · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_createDigital(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/digital', { method: 'POST', body });
  }

  /** POST /api/v1/creator/digital/{productId}/private-artifact · operationId: creator_uploadDigitalArtifact · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_uploadDigitalArtifact(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/creator/digital/{productId}/private-artifact', { method: 'POST', pathParams: { productId } });
  }

  /** POST /api/v1/creator/digital/mint-licenses · operationId: creator_mintLicenses · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_mintLicenses(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/digital/mint-licenses', { method: 'POST', body });
  }

  /** POST /api/v1/creator/digital/private · operationId: creator_createPrivateDigital · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_createPrivateDigital(): Promise<unknown> {
    return this.client.request('/api/v1/creator/digital/private', { method: 'POST' });
  }

  /** GET /api/v1/creator/leaderboard · operationId: creator_leaderboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_leaderboard(): Promise<unknown> {
    return this.client.request('/api/v1/creator/leaderboard', { method: 'GET' });
  }

  /** GET /api/v1/creator/library · operationId: creator_myLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_myLibrary(): Promise<unknown> {
    return this.client.request('/api/v1/creator/library', { method: 'GET' });
  }

  /** GET /api/v1/creator/library/{digitalProductId}/content · operationId: creator_downloadPrivateContent · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_downloadPrivateContent(digitalProductId: string): Promise<unknown> {
    return this.client.request('/api/v1/creator/library/{digitalProductId}/content', { method: 'GET', pathParams: { digitalProductId } });
  }

  /** POST /api/v1/creator/library/{digitalProductId}/download · operationId: creator_download · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_download(digitalProductId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/library/{digitalProductId}/download', { method: 'POST', pathParams: { digitalProductId }, body });
  }

  /** POST /api/v1/creator/licenses/verify · operationId: creator_verifyLicense · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_verifyLicense(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/licenses/verify', { method: 'POST', body });
  }

  /** GET /api/v1/creator/onboarding · operationId: creator_getOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_getOnboarding(): Promise<unknown> {
    return this.client.request('/api/v1/creator/onboarding', { method: 'GET' });
  }

  /** POST /api/v1/creator/onboarding/complete · operationId: creator_completeStep · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_completeStep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/onboarding/complete', { method: 'POST', body });
  }

  /** PUT /api/v1/creator/onboarding/payment · operationId: creator_saveOnboardingPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_saveOnboardingPayment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/onboarding/payment', { method: 'PUT', body });
  }

  /** POST /api/v1/creator/progress · operationId: creator_upsertProgress · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_upsertProgress(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/creator/progress', { method: 'POST', body });
  }

  /** GET /api/v1/creator/progress/{digitalProductId} · operationId: creator_getProgress · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_getProgress(digitalProductId: string): Promise<unknown> {
    return this.client.request('/api/v1/creator/progress/{digitalProductId}', { method: 'GET', pathParams: { digitalProductId } });
  }

  /** GET /api/v1/creator/stats · operationId: creator_myCreatorStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async creator_myCreatorStats(): Promise<unknown> {
    return this.client.request('/api/v1/creator/stats', { method: 'GET' });
  }

  /** POST /api/v1/crm/churn/{userId} · operationId: customer360_churn · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_churn(userId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/crm/churn/{userId}', { method: 'POST', pathParams: { userId }, body });
  }

  /** GET /api/v1/crm/profiles/{userId} · operationId: customer360_getProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_getProfile(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/crm/profiles/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** GET /api/v1/crm/profiles/{userId}/timeline · operationId: customer360_timeline · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_timeline(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/crm/profiles/{userId}/timeline', { method: 'GET', pathParams: { userId } });
  }

  /** POST /api/v1/crm/support-tickets · operationId: customer360_createTicket · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_createTicket(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/crm/support-tickets', { method: 'POST', body });
  }

  /** PATCH /api/v1/crm/support-tickets/{id} · operationId: customer360_updateTicket · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_updateTicket(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/crm/support-tickets/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/crm/support-tickets/{id}/escalate · operationId: customer360_escalateTicket · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_escalateTicket(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/crm/support-tickets/{id}/escalate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/crm/support-tickets/mine · operationId: customer360_myTickets · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_myTickets(): Promise<unknown> {
    return this.client.request('/api/v1/crm/support-tickets/mine', { method: 'GET' });
  }

  /** GET /api/v1/crm/support-tickets/queue · operationId: customer360_supportQueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async customer360_supportQueue(): Promise<unknown> {
    return this.client.request('/api/v1/crm/support-tickets/queue', { method: 'GET' });
  }

  /** GET /api/v1/currency/audit · operationId: currency_auditLog · public endpoint (no bearer token required) */
  async currency_auditLog(): Promise<unknown> {
    return this.client.request('/api/v1/currency/audit', { method: 'GET' });
  }

  /** GET /api/v1/currency/config · operationId: currency_getConfig · public endpoint (no bearer token required) */
  async currency_getConfig(): Promise<unknown> {
    return this.client.request('/api/v1/currency/config', { method: 'GET' });
  }

  /** PUT /api/v1/currency/config · operationId: currency_putConfig · public endpoint (no bearer token required) */
  async currency_putConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/config', { method: 'PUT', body });
  }

  /** POST /api/v1/currency/config/default-currency/confirm · operationId: currency_defaultCurrencyConfirm · public endpoint (no bearer token required) */
  async currency_defaultCurrencyConfirm(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/config/default-currency/confirm', { method: 'POST', body });
  }

  /** POST /api/v1/currency/config/default-currency/preview · operationId: currency_defaultCurrencyPreview · public endpoint (no bearer token required) */
  async currency_defaultCurrencyPreview(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/config/default-currency/preview', { method: 'POST', body });
  }

  /** GET /api/v1/currency/convert · operationId: currency_convert · public endpoint (no bearer token required) */
  async currency_convert(): Promise<unknown> {
    return this.client.request('/api/v1/currency/convert', { method: 'GET' });
  }

  /** GET /api/v1/currency/listing-currencies · operationId: currency_listingCurrencies · public endpoint (no bearer token required) */
  async currency_listingCurrencies(): Promise<unknown> {
    return this.client.request('/api/v1/currency/listing-currencies', { method: 'GET' });
  }

  /** GET /api/v1/currency/listing-price/{entityType}/{entityId} · operationId: currency_listingPrice · requires bearer JWT (tenant scoping server-side via RLS) */
  async currency_listingPrice(entityType: string, entityId: string): Promise<unknown> {
    return this.client.request('/api/v1/currency/listing-price/{entityType}/{entityId}', { method: 'GET', pathParams: { entityType, entityId } });
  }

  /** POST /api/v1/currency/listing-prices · operationId: currency_listingPricesBatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async currency_listingPricesBatch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/listing-prices', { method: 'POST', body });
  }

  /** GET /api/v1/currency/provider-credential · operationId: currency_getProviderCredential · public endpoint (no bearer token required) */
  async currency_getProviderCredential(): Promise<unknown> {
    return this.client.request('/api/v1/currency/provider-credential', { method: 'GET' });
  }

  /** PUT /api/v1/currency/provider-credential · operationId: currency_putProviderCredential · public endpoint (no bearer token required) */
  async currency_putProviderCredential(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/provider-credential', { method: 'PUT', body });
  }

  /** POST /api/v1/currency/quote · operationId: currency_quote · requires bearer JWT (tenant scoping server-side via RLS) */
  async currency_quote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/quote', { method: 'POST', body });
  }

  /** GET /api/v1/currency/rates · operationId: currency_rates · public endpoint (no bearer token required) */
  async currency_rates(): Promise<unknown> {
    return this.client.request('/api/v1/currency/rates', { method: 'GET' });
  }

  /** PUT /api/v1/currency/rates/manual · operationId: currency_putManualRate · public endpoint (no bearer token required) */
  async currency_putManualRate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/rates/manual', { method: 'PUT', body });
  }

  /** GET /api/v1/currency/sync · operationId: currency_getSyncStatus · public endpoint (no bearer token required) */
  async currency_getSyncStatus(): Promise<unknown> {
    return this.client.request('/api/v1/currency/sync', { method: 'GET' });
  }

  /** POST /api/v1/currency/sync · operationId: currency_triggerSync · public endpoint (no bearer token required) */
  async currency_triggerSync(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/sync', { method: 'POST', body });
  }

  /** POST /api/v1/currency/test-conversion · operationId: currency_adminTestConversion · public endpoint (no bearer token required) */
  async currency_adminTestConversion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/currency/test-conversion', { method: 'POST', body });
  }

  /** GET /api/v1/customer-care/agents · operationId: customerCareWorkforce_listProfiles · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_listProfiles(): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/agents', { method: 'GET' });
  }

  /** GET /api/v1/customer-care/analytics · operationId: customerCareWorkforce_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_listAnalytics(): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/analytics', { method: 'GET' });
  }

  /** POST /api/v1/customer-care/analytics · operationId: customerCareWorkforce_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_upsertAnalytics(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/analytics', { method: 'POST', body });
  }

  /** GET /api/v1/customer-care/conversations · operationId: customerCareWorkforce_listConversations · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_listConversations(): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/conversations', { method: 'GET' });
  }

  /** POST /api/v1/customer-care/conversations · operationId: customerCareWorkforce_createConversation · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_createConversation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/conversations', { method: 'POST', body });
  }

  /** PATCH /api/v1/customer-care/conversations/{id} · operationId: customerCareWorkforce_updateConversation · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_updateConversation(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/conversations/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/customer-care/conversations/{id}/messages · operationId: customerCareWorkforce_appendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_appendMessage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/conversations/{id}/messages', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/customer-care/escalations · operationId: customerCareWorkforce_listEscalations · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_listEscalations(): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/escalations', { method: 'GET' });
  }

  /** POST /api/v1/customer-care/escalations · operationId: customerCareWorkforce_createEscalation · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_createEscalation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/escalations', { method: 'POST', body });
  }

  /** POST /api/v1/customer-care/escalations/{id}/resolve · operationId: customerCareWorkforce_resolveEscalation · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_resolveEscalation(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/escalations/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/customer-care/identities · operationId: customerCareWorkforce_assignIdentities · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_assignIdentities(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/identities', { method: 'POST', body });
  }

  /** GET /api/v1/customer-care/supervision · operationId: customerCareWorkforce_listSupervisionEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_listSupervisionEvents(): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/supervision', { method: 'GET' });
  }

  /** POST /api/v1/customer-care/supervision · operationId: customerCareWorkforce_createSupervisionEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_createSupervisionEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/supervision', { method: 'POST', body });
  }

  /** POST /api/v1/customer-care/visual-discovery · operationId: customerCareWorkforce_visualDiscoveryConversational · requires bearer JWT (tenant scoping server-side via RLS) */
  async customerCareWorkforce_visualDiscoveryConversational(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer-care/visual-discovery', { method: 'POST', body });
  }

  /** GET /api/v1/customer/invoices · operationId: invoice_listCustomerInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_listCustomerInvoices(): Promise<unknown> {
    return this.client.request('/api/v1/customer/invoices', { method: 'GET' });
  }

  /** GET /api/v1/customer/invoices/{id} · operationId: invoice_getCustomerInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_getCustomerInvoice(id: string): Promise<unknown> {
    return this.client.request('/api/v1/customer/invoices/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/customer/invoices/{id}/pay · operationId: invoice_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_initiatePayment(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/customer/invoices/{id}/pay', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/customer/invoices/{id}/pdf · operationId: invoice_downloadCustomerInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_downloadCustomerInvoicePdf(id: string): Promise<unknown> {
    return this.client.request('/api/v1/customer/invoices/{id}/pdf', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/data-governance/catalog · operationId: dataGovernance_listCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataGovernance_listCatalog(): Promise<unknown> {
    return this.client.request('/api/v1/data-governance/catalog', { method: 'GET' });
  }

  /** POST /api/v1/data-governance/catalog · operationId: dataGovernance_createCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataGovernance_createCatalog(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/data-governance/catalog', { method: 'POST', body });
  }

  /** GET /api/v1/data-governance/compliance-reports · operationId: dataGovernance_complianceReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataGovernance_complianceReports(): Promise<unknown> {
    return this.client.request('/api/v1/data-governance/compliance-reports', { method: 'GET' });
  }

  /** GET /api/v1/data-governance/quality-reports · operationId: dataGovernance_qualityReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataGovernance_qualityReports(): Promise<unknown> {
    return this.client.request('/api/v1/data-governance/quality-reports', { method: 'GET' });
  }

  /** GET /api/v1/data-mesh/contracts · operationId: dataMesh_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataMesh_listContracts(): Promise<unknown> {
    return this.client.request('/api/v1/data-mesh/contracts', { method: 'GET' });
  }

  /** POST /api/v1/data-mesh/contracts · operationId: dataMesh_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataMesh_createContract(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/data-mesh/contracts', { method: 'POST', body });
  }

  /** GET /api/v1/data-mesh/products · operationId: dataMesh_listProducts · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataMesh_listProducts(): Promise<unknown> {
    return this.client.request('/api/v1/data-mesh/products', { method: 'GET' });
  }

  /** POST /api/v1/data-mesh/products · operationId: dataMesh_createProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataMesh_createProduct(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/data-mesh/products', { method: 'POST', body });
  }

  /** POST /api/v1/data-platform/etl-jobs · operationId: dataPlatform_createEtl · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataPlatform_createEtl(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/data-platform/etl-jobs', { method: 'POST', body });
  }

  /** POST /api/v1/data-platform/lakes · operationId: dataPlatform_createLake · requires bearer JWT (tenant scoping server-side via RLS) */
  async dataPlatform_createLake(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/data-platform/lakes', { method: 'POST', body });
  }

  /** GET /api/v1/decision-management/tables · operationId: decisionManagement_listTables · requires bearer JWT (tenant scoping server-side via RLS) */
  async decisionManagement_listTables(): Promise<unknown> {
    return this.client.request('/api/v1/decision-management/tables', { method: 'GET' });
  }

  /** POST /api/v1/decision-management/tables · operationId: decisionManagement_createTable · requires bearer JWT (tenant scoping server-side via RLS) */
  async decisionManagement_createTable(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/decision-management/tables', { method: 'POST', body });
  }

  /** GET /api/v1/decision-management/trees · operationId: decisionManagement_listTrees · requires bearer JWT (tenant scoping server-side via RLS) */
  async decisionManagement_listTrees(): Promise<unknown> {
    return this.client.request('/api/v1/decision-management/trees', { method: 'GET' });
  }

  /** POST /api/v1/decision-management/trees · operationId: decisionManagement_createTree · requires bearer JWT (tenant scoping server-side via RLS) */
  async decisionManagement_createTree(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/decision-management/trees', { method: 'POST', body });
  }

  /** GET /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_listEvolutionReviews · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_listEvolutionReviews(): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/evolution-reviews', { method: 'GET' });
  }

  /** POST /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_createEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_createEvolutionReview(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/evolution-reviews', { method: 'POST', body });
  }

  /** POST /api/v1/delivery-framework/evolution-reviews/{id}/complete · operationId: deliveryFramework_completeEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_completeEvolutionReview(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/evolution-reviews/{id}/complete', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_listPipelines · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_listPipelines(): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/pipelines', { method: 'GET' });
  }

  /** POST /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_createPipelineStage · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_createPipelineStage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/pipelines', { method: 'POST', body });
  }

  /** POST /api/v1/delivery-framework/pipelines/{id}/gate · operationId: deliveryFramework_setGatePassed · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_setGatePassed(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/pipelines/{id}/gate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_listRefImpls · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_listRefImpls(): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/reference-implementations', { method: 'GET' });
  }

  /** POST /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_addRefImpl · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_addRefImpl(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/reference-implementations', { method: 'POST', body });
  }

  /** GET /api/v1/delivery-framework/repositories · operationId: deliveryFramework_listRepositories · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_listRepositories(): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/repositories', { method: 'GET' });
  }

  /** POST /api/v1/delivery-framework/repositories · operationId: deliveryFramework_createRepository · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_createRepository(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/repositories', { method: 'POST', body });
  }

  /** POST /api/v1/delivery-framework/repositories/{id}/populate · operationId: deliveryFramework_markPopulated · requires bearer JWT (tenant scoping server-side via RLS) */
  async deliveryFramework_markPopulated(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery-framework/repositories/{id}/populate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/delivery/addresses · operationId: delivery_listAddresses · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_listAddresses(): Promise<unknown> {
    return this.client.request('/api/v1/delivery/addresses', { method: 'GET' });
  }

  /** POST /api/v1/delivery/addresses · operationId: delivery_createAddress · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_createAddress(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/addresses', { method: 'POST', body });
  }

  /** PATCH /api/v1/delivery/addresses/{id} · operationId: delivery_updateAddress · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_updateAddress(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/addresses/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** DELETE /api/v1/delivery/addresses/{id} · operationId: delivery_deleteAddress · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_deleteAddress(id: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/addresses/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/delivery/options · operationId: delivery_listOptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_listOptions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/options', { method: 'POST', body });
  }

  /** GET /api/v1/delivery/orders/{orderId}/shipments · operationId: delivery_orderShipments · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_orderShipments(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/orders/{orderId}/shipments', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/delivery/orders/{orderId}/tracking · operationId: delivery_trackOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_trackOrder(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/orders/{orderId}/tracking', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/delivery/pickup-parcels · operationId: delivery_myPickupParcels · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_myPickupParcels(): Promise<unknown> {
    return this.client.request('/api/v1/delivery/pickup-parcels', { method: 'GET' });
  }

  /** GET /api/v1/delivery/pickup-points · operationId: delivery_pickupPoints · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_pickupPoints(): Promise<unknown> {
    return this.client.request('/api/v1/delivery/pickup-points', { method: 'GET' });
  }

  /** POST /api/v1/delivery/quotes · operationId: delivery_createQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_createQuote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/quotes', { method: 'POST', body });
  }

  /** GET /api/v1/delivery/quotes/{quoteRef} · operationId: delivery_getQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_getQuote(quoteRef: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/quotes/{quoteRef}', { method: 'GET', pathParams: { quoteRef } });
  }

  /** GET /api/v1/delivery/returns · operationId: delivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_listReturns(): Promise<unknown> {
    return this.client.request('/api/v1/delivery/returns', { method: 'GET' });
  }

  /** POST /api/v1/delivery/returns · operationId: delivery_requestReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_requestReturn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/returns', { method: 'POST', body });
  }

  /** GET /api/v1/delivery/returns/{id} · operationId: delivery_getReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_getReturn(id: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/returns/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/delivery/returns/eligibility/{orderId} · operationId: delivery_returnEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_returnEligibility(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/returns/eligibility/{orderId}', { method: 'GET', pathParams: { orderId } });
  }

  /** POST /api/v1/delivery/shipments/{shipmentId}/confirm-delivery · operationId: delivery_confirmDelivery · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_confirmDelivery(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/shipments/{shipmentId}/confirm-delivery', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** POST /api/v1/delivery/shipments/{shipmentId}/confirm-evidence · operationId: delivery_confirmDeliveryWithEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_confirmDeliveryWithEvidence(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/shipments/{shipmentId}/confirm-evidence', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** POST /api/v1/delivery/shipments/{shipmentId}/delivery-code · operationId: delivery_requestDeliveryCode · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_requestDeliveryCode(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/delivery/shipments/{shipmentId}/delivery-code', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** GET /api/v1/delivery/track/{trackingNumber} · operationId: delivery_trackShipment · requires bearer JWT (tenant scoping server-side via RLS) */
  async delivery_trackShipment(trackingNumber: string): Promise<unknown> {
    return this.client.request('/api/v1/delivery/track/{trackingNumber}', { method: 'GET', pathParams: { trackingNumber } });
  }

  /** GET /api/v1/developer/admin/apps · operationId: giftCardApiAdmin_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_listApps(): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/apps', { method: 'GET' });
  }

  /** PATCH /api/v1/developer/admin/apps/{userId} · operationId: giftCardApiAdmin_configureApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_configureApp(userId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/apps/{userId}', { method: 'PATCH', pathParams: { userId }, body });
  }

  /** POST /api/v1/developer/admin/apps/{userId}/approval · operationId: giftCardApiAdmin_approveApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_approveApp(userId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/apps/{userId}/approval', { method: 'POST', pathParams: { userId }, body });
  }

  /** GET /api/v1/developer/admin/audit · operationId: giftCardApiAdmin_auditLog · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_auditLog(): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/audit', { method: 'GET' });
  }

  /** PATCH /api/v1/developer/admin/keys/{keyId} · operationId: giftCardApiAdmin_configureKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_configureKey(keyId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/keys/{keyId}', { method: 'PATCH', pathParams: { keyId }, body });
  }

  /** POST /api/v1/developer/admin/keys/{keyId}/revoke · operationId: giftCardApiAdmin_revokeKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_revokeKey(keyId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/keys/{keyId}/revoke', { method: 'POST', pathParams: { keyId }, body });
  }

  /** GET /api/v1/developer/admin/usage · operationId: giftCardApiAdmin_usageStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardApiAdmin_usageStats(): Promise<unknown> {
    return this.client.request('/api/v1/developer/admin/usage', { method: 'GET' });
  }

  /** GET /api/v1/developer/api-keys · operationId: developerPlatform_listKeys · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_listKeys(): Promise<unknown> {
    return this.client.request('/api/v1/developer/api-keys', { method: 'GET' });
  }

  /** POST /api/v1/developer/api-keys · operationId: developerPlatform_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_createKey(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/api-keys', { method: 'POST', body });
  }

  /** DELETE /api/v1/developer/api-keys/{id} · operationId: developerPlatform_revokeKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_revokeKey(id: string): Promise<unknown> {
    return this.client.request('/api/v1/developer/api-keys/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/developer/api-keys/{id}/rotate · operationId: developerPlatform_rotateKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_rotateKey(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/api-keys/{id}/rotate', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/developer/production-access · operationId: developerPlatform_productionAccessRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_productionAccessRequest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/production-access', { method: 'POST', body });
  }

  /** GET /api/v1/developer/usage · operationId: developerPlatform_usage · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_usage(): Promise<unknown> {
    return this.client.request('/api/v1/developer/usage', { method: 'GET' });
  }

  /** GET /api/v1/developer/webhooks · operationId: developerPlatform_listHooks · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_listHooks(): Promise<unknown> {
    return this.client.request('/api/v1/developer/webhooks', { method: 'GET' });
  }

  /** POST /api/v1/developer/webhooks · operationId: developerPlatform_createHook · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_createHook(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/webhooks', { method: 'POST', body });
  }

  /** DELETE /api/v1/developer/webhooks/{id} · operationId: developerPlatform_deleteHook · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_deleteHook(id: string): Promise<unknown> {
    return this.client.request('/api/v1/developer/webhooks/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/developer/webhooks/{id}/rotate-secret · operationId: developerPlatform_rotateHookSecret · requires bearer JWT (tenant scoping server-side via RLS) */
  async developerPlatform_rotateHookSecret(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developer/webhooks/{id}/rotate-secret', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/developers/api-keys · operationId: developers_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async developers_createKey(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developers/api-keys', { method: 'POST', body });
  }

  /** POST /api/v1/developers/api-keys/{id}/rotate · operationId: developers_rotateKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async developers_rotateKey(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/developers/api-keys/{id}/rotate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/developers/me · operationId: developers_me · public endpoint (no bearer token required) */
  async developers_me(): Promise<unknown> {
    return this.client.request('/api/v1/developers/me', { method: 'GET' });
  }

  /** GET /api/v1/developers/me/session · operationId: developers_meSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async developers_meSession(): Promise<unknown> {
    return this.client.request('/api/v1/developers/me/session', { method: 'GET' });
  }

  /** POST /api/v1/digital-identity/credentials · operationId: digitalIdentity_createCredential · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_createCredential(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/credentials', { method: 'POST', body });
  }

  /** GET /api/v1/digital-identity/identities/{identityId}/credentials · operationId: digitalIdentity_listCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_listCredentials(identityId: string): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/identities/{identityId}/credentials', { method: 'GET', pathParams: { identityId } });
  }

  /** POST /api/v1/digital-identity/trust-chains · operationId: digitalIdentity_addTrustChain · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_addTrustChain(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/trust-chains', { method: 'POST', body });
  }

  /** GET /api/v1/digital-identity/users/{userId}/verifiable-credentials · operationId: digitalIdentity_listVcs · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_listVcs(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/users/{userId}/verifiable-credentials', { method: 'GET', pathParams: { userId } });
  }

  /** POST /api/v1/digital-identity/verifiable-credentials · operationId: digitalIdentity_issueVc · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_issueVc(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/verifiable-credentials', { method: 'POST', body });
  }

  /** POST /api/v1/digital-identity/verifiable-credentials/{id}/revoke · operationId: digitalIdentity_revokeVc · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_revokeVc(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/verifiable-credentials/{id}/revoke', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/digital-identity/wallets · operationId: digitalIdentity_upsertWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalIdentity_upsertWallet(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-identity/wallets', { method: 'POST', body });
  }

  /** GET /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_listNetworks · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwinPlatform_listNetworks(): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin-platform/networks', { method: 'GET' });
  }

  /** POST /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_createNetwork · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwinPlatform_createNetwork(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin-platform/networks', { method: 'POST', body });
  }

  /** POST /api/v1/digital-twin-platform/networks/{id}/health · operationId: digitalTwinPlatform_updateHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwinPlatform_updateHealth(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin-platform/networks/{id}/health', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_listReplays · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwinPlatform_listReplays(): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin-platform/replays', { method: 'GET' });
  }

  /** POST /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_createReplay · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwinPlatform_createReplay(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin-platform/replays', { method: 'POST', body });
  }

  /** GET /api/v1/digital-twin/assets · operationId: digitalTwin_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwin_listAssets(): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin/assets', { method: 'GET' });
  }

  /** POST /api/v1/digital-twin/assets · operationId: digitalTwin_createAsset · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwin_createAsset(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin/assets', { method: 'POST', body });
  }

  /** POST /api/v1/digital-twin/assets/{id}/events · operationId: digitalTwin_recordEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwin_recordEvent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin/assets/{id}/events', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/digital-twin/assets/{id}/metrics · operationId: digitalTwin_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwin_recordMetric(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin/assets/{id}/metrics', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/digital-twin/assets/{id}/simulate · operationId: digitalTwin_simulate · requires bearer JWT (tenant scoping server-side via RLS) */
  async digitalTwin_simulate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/digital-twin/assets/{id}/simulate', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/discovery/recompute · operationId: discoveryAdmin_recomputeHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async discoveryAdmin_recomputeHandler(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/discovery/recompute', { method: 'POST', body });
  }

  /** GET /api/v1/disputes · operationId: dispute_listDisputes · requires bearer JWT (tenant scoping server-side via RLS) */
  async dispute_listDisputes(): Promise<unknown> {
    return this.client.request('/api/v1/disputes', { method: 'GET' });
  }

  /** POST /api/v1/disputes · operationId: dispute_openDispute · requires bearer JWT (tenant scoping server-side via RLS) */
  async dispute_openDispute(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/disputes', { method: 'POST', body });
  }

  /** PUT /api/v1/disputes/{id}/resolve · operationId: dispute_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
  async dispute_resolveDispute(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/disputes/{id}/resolve', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/documentation/pages · operationId: documentationArchitecture_addPage · requires bearer JWT (tenant scoping server-side via RLS) */
  async documentationArchitecture_addPage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/documentation/pages', { method: 'POST', body });
  }

  /** GET /api/v1/documentation/volumes · operationId: documentationArchitecture_listVolumes · requires bearer JWT (tenant scoping server-side via RLS) */
  async documentationArchitecture_listVolumes(): Promise<unknown> {
    return this.client.request('/api/v1/documentation/volumes', { method: 'GET' });
  }

  /** POST /api/v1/documentation/volumes · operationId: documentationArchitecture_createVolume · requires bearer JWT (tenant scoping server-side via RLS) */
  async documentationArchitecture_createVolume(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/documentation/volumes', { method: 'POST', body });
  }

  /** GET /api/v1/documentation/volumes/{volumeId}/pages · operationId: documentationArchitecture_listPages · requires bearer JWT (tenant scoping server-side via RLS) */
  async documentationArchitecture_listPages(volumeId: string): Promise<unknown> {
    return this.client.request('/api/v1/documentation/volumes/{volumeId}/pages', { method: 'GET', pathParams: { volumeId } });
  }

  /** GET /api/v1/ecosystem/apps · operationId: ecosystem_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_listApps(): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/apps', { method: 'GET' });
  }

  /** POST /api/v1/ecosystem/apps · operationId: ecosystem_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_createApp(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/apps', { method: 'POST', body });
  }

  /** POST /api/v1/ecosystem/apps/{id}/install · operationId: ecosystem_installApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_installApp(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/apps/{id}/install', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ecosystem/rules · operationId: ecosystem_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_listRules(): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/rules', { method: 'GET' });
  }

  /** POST /api/v1/ecosystem/rules · operationId: ecosystem_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_createRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/rules', { method: 'POST', body });
  }

  /** GET /api/v1/ecosystem/tenants · operationId: ecosystem_listTenants · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_listTenants(): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/tenants', { method: 'GET' });
  }

  /** POST /api/v1/ecosystem/tenants · operationId: ecosystem_createTenant · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_createTenant(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/tenants', { method: 'POST', body });
  }

  /** PUT /api/v1/ecosystem/tenants/{id}/plan · operationId: ecosystem_updateTenantPlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_updateTenantPlan(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/tenants/{id}/plan', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/ecosystem/themes · operationId: ecosystem_listThemes · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_listThemes(): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/themes', { method: 'GET' });
  }

  /** POST /api/v1/ecosystem/themes · operationId: ecosystem_createTheme · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_createTheme(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/themes', { method: 'POST', body });
  }

  /** PUT /api/v1/ecosystem/themes/{id}/activate · operationId: ecosystem_activateTheme · requires bearer JWT (tenant scoping server-side via RLS) */
  async ecosystem_activateTheme(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ecosystem/themes/{id}/activate', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/edge/cache · operationId: edgeOffline_upsertCache · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_upsertCache(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/edge/cache', { method: 'POST', body });
  }

  /** POST /api/v1/edge/conflicts · operationId: edgeOffline_openConflict · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_openConflict(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/edge/conflicts', { method: 'POST', body });
  }

  /** POST /api/v1/edge/conflicts/{id}/resolve · operationId: edgeOffline_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_resolveConflict(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/edge/conflicts/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/edge/devices · operationId: edgeOffline_listDevices · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_listDevices(): Promise<unknown> {
    return this.client.request('/api/v1/edge/devices', { method: 'GET' });
  }

  /** POST /api/v1/edge/devices · operationId: edgeOffline_registerDevice · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_registerDevice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/edge/devices', { method: 'POST', body });
  }

  /** GET /api/v1/edge/queue · operationId: edgeOffline_listQueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_listQueue(): Promise<unknown> {
    return this.client.request('/api/v1/edge/queue', { method: 'GET' });
  }

  /** POST /api/v1/edge/queue · operationId: edgeOffline_enqueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_enqueue(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/edge/queue', { method: 'POST', body });
  }

  /** POST /api/v1/edge/queue/{id}/synced · operationId: edgeOffline_markSynced · requires bearer JWT (tenant scoping server-side via RLS) */
  async edgeOffline_markSynced(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/edge/queue/{id}/synced', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_listStandards · requires bearer JWT (tenant scoping server-side via RLS) */
  async engineeringBlueprint_listStandards(): Promise<unknown> {
    return this.client.request('/api/v1/engineering-blueprint/standards', { method: 'GET' });
  }

  /** POST /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_createStandard · requires bearer JWT (tenant scoping server-side via RLS) */
  async engineeringBlueprint_createStandard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/engineering-blueprint/standards', { method: 'POST', body });
  }

  /** GET /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_listAssets(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/assets', { method: 'GET' });
  }

  /** POST /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_createAsset · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_createAsset(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/assets', { method: 'POST', body });
  }

  /** POST /api/v1/enterprise-assets/assets/{id}/assign · operationId: enterpriseAsset_assignAsset · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_assignAsset(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/assets/{id}/assign', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/enterprise-assets/audits · operationId: enterpriseAsset_conductAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_conductAudit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/audits', { method: 'POST', body });
  }

  /** POST /api/v1/enterprise-assets/depreciation · operationId: enterpriseAsset_recordDepreciation · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_recordDepreciation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/depreciation', { method: 'POST', body });
  }

  /** GET /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_listMaintenance · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_listMaintenance(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/maintenance', { method: 'GET' });
  }

  /** POST /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_scheduleMaintenance · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterpriseAsset_scheduleMaintenance(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise-assets/maintenance', { method: 'POST', body });
  }

  /** GET /api/v1/enterprise/ai-models · operationId: enterprisePlatform_listModels · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listModels(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/ai-models', { method: 'GET' });
  }

  /** POST /api/v1/enterprise/ai-models · operationId: enterprisePlatform_createModel · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_createModel(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/ai-models', { method: 'POST', body });
  }

  /** PUT /api/v1/enterprise/ai-models/{id}/deploy · operationId: enterprisePlatform_deployModel · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_deployModel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/ai-models/{id}/deploy', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/enterprise/ai-models/{id}/retire · operationId: enterprisePlatform_retireModel · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_retireModel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/ai-models/{id}/retire', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_listPrompts · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listPrompts(modelId: string): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/ai-models/{modelId}/prompts', { method: 'GET', pathParams: { modelId } });
  }

  /** POST /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_createPrompt · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_createPrompt(modelId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/ai-models/{modelId}/prompts', { method: 'POST', pathParams: { modelId }, body });
  }

  /** GET /api/v1/enterprise/crm/customer-360 · operationId: enterprisePlatform_customer360 · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_customer360(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/crm/customer-360', { method: 'GET' });
  }

  /** GET /api/v1/enterprise/crm/customer-360/{userId} · operationId: enterprisePlatform_customer360_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_customer360_2(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/crm/customer-360/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** GET /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_listSegments · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listSegments(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/crm/segments', { method: 'GET' });
  }

  /** POST /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_createSegment · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_createSegment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/crm/segments', { method: 'POST', body });
  }

  /** GET /api/v1/enterprise/documents · operationId: enterprisePlatform_listDocs · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listDocs(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/documents', { method: 'GET' });
  }

  /** POST /api/v1/enterprise/documents · operationId: enterprisePlatform_uploadDoc · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_uploadDoc(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/documents', { method: 'POST', body });
  }

  /** GET /api/v1/enterprise/documents/{id} · operationId: enterprisePlatform_getDoc · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_getDoc(id: string): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/documents/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/enterprise/elevations · operationId: enterprisePlatform_listElevations · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listElevations(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/elevations', { method: 'GET' });
  }

  /** POST /api/v1/enterprise/elevations · operationId: enterprisePlatform_requestElevation · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_requestElevation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/elevations', { method: 'POST', body });
  }

  /** PUT /api/v1/enterprise/elevations/{id}/decide · operationId: enterprisePlatform_decideElevation · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_decideElevation(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/elevations/{id}/decide', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/enterprise/iam/abac-policies · operationId: enterprisePlatform_listAbacPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listAbacPolicies(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/iam/abac-policies', { method: 'GET' });
  }

  /** GET /api/v1/enterprise/sso · operationId: enterprisePlatform_listSso · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_listSso(): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/sso', { method: 'GET' });
  }

  /** POST /api/v1/enterprise/sso · operationId: enterprisePlatform_upsertSso · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_upsertSso(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/sso', { method: 'POST', body });
  }

  /** PUT /api/v1/enterprise/sso/{provider} · operationId: enterprisePlatform_toggleSso · requires bearer JWT (tenant scoping server-side via RLS) */
  async enterprisePlatform_toggleSso(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/enterprise/sso/{provider}', { method: 'PUT', pathParams: { provider }, body });
  }

  /** POST /api/v1/erp/conflicts/{conflictId}/resolve · operationId: erpIntegration_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS) */
  async erpIntegration_resolveConflict(conflictId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/erp/conflicts/{conflictId}/resolve', { method: 'POST', pathParams: { conflictId }, body });
  }

  /** GET /api/v1/erp/integrations · operationId: erpIntegration_listIntegrations · requires bearer JWT (tenant scoping server-side via RLS) */
  async erpIntegration_listIntegrations(): Promise<unknown> {
    return this.client.request('/api/v1/erp/integrations', { method: 'GET' });
  }

  /** POST /api/v1/erp/integrations · operationId: erpIntegration_createIntegration · requires bearer JWT (tenant scoping server-side via RLS) */
  async erpIntegration_createIntegration(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/erp/integrations', { method: 'POST', body });
  }

  /** GET /api/v1/erp/integrations/{id}/conflicts · operationId: erpIntegration_listConflicts · requires bearer JWT (tenant scoping server-side via RLS) */
  async erpIntegration_listConflicts(id: string): Promise<unknown> {
    return this.client.request('/api/v1/erp/integrations/{id}/conflicts', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/erp/integrations/{id}/mapping-rules · operationId: erpIntegration_createMapping · requires bearer JWT (tenant scoping server-side via RLS) */
  async erpIntegration_createMapping(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/erp/integrations/{id}/mapping-rules', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/erp/integrations/{id}/sync-logs · operationId: erpIntegration_listSyncLogs · requires bearer JWT (tenant scoping server-side via RLS) */
  async erpIntegration_listSyncLogs(id: string): Promise<unknown> {
    return this.client.request('/api/v1/erp/integrations/{id}/sync-logs', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/escrow · operationId: escrow_listEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
  async escrow_listEscrow(): Promise<unknown> {
    return this.client.request('/api/v1/escrow', { method: 'GET' });
  }

  /** POST /api/v1/escrow/{id}/freeze · operationId: escrow_freezeEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
  async escrow_freezeEscrow(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/escrow/{id}/freeze', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/escrow/{id}/refund · operationId: escrow_refundEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
  async escrow_refundEscrow(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/escrow/{id}/refund', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/escrow/{id}/release · operationId: escrow_releaseEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
  async escrow_releaseEscrow(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/escrow/{id}/release', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/escrow/{id}/unfreeze · operationId: escrow_unfreezeEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
  async escrow_unfreezeEscrow(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/escrow/{id}/unfreeze', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/escrow/stats · operationId: escrow_getEscrowStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async escrow_getEscrowStats(): Promise<unknown> {
    return this.client.request('/api/v1/escrow/stats', { method: 'GET' });
  }

  /** GET /api/v1/esg/carbon · operationId: esgIntelligence_listCarbon · requires bearer JWT (tenant scoping server-side via RLS) */
  async esgIntelligence_listCarbon(): Promise<unknown> {
    return this.client.request('/api/v1/esg/carbon', { method: 'GET' });
  }

  /** POST /api/v1/esg/carbon · operationId: esgIntelligence_recordCarbon · requires bearer JWT (tenant scoping server-side via RLS) */
  async esgIntelligence_recordCarbon(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/esg/carbon', { method: 'POST', body });
  }

  /** POST /api/v1/esg/carbon-goals · operationId: esgIntelligence_createGoal · requires bearer JWT (tenant scoping server-side via RLS) */
  async esgIntelligence_createGoal(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/esg/carbon-goals', { method: 'POST', body });
  }

  /** POST /api/v1/esg/metrics · operationId: esgIntelligence_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
  async esgIntelligence_recordMetric(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/esg/metrics', { method: 'POST', body });
  }

  /** GET /api/v1/esg/reports · operationId: esgIntelligence_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async esgIntelligence_listReports(): Promise<unknown> {
    return this.client.request('/api/v1/esg/reports', { method: 'GET' });
  }

  /** POST /api/v1/esg/reports · operationId: esgIntelligence_upsertReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async esgIntelligence_upsertReport(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/esg/reports', { method: 'POST', body });
  }

  /** GET /api/v1/events · operationId: event_listEvents · public endpoint (no bearer token required) */
  async event_listEvents(): Promise<unknown> {
    return this.client.request('/api/v1/events', { method: 'GET' });
  }

  /** POST /api/v1/events · operationId: event_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_createEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events', { method: 'POST', body });
  }

  /** GET /api/v1/events/{id} · operationId: event_getEvent · public endpoint (no bearer token required) */
  async event_getEvent(id: string): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/events/{id} · operationId: event_updateEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_updateEvent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/events/{id}/publish · operationId: event_publishEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_publishEvent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}/publish', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/events/{id}/purchase · operationId: event_purchaseTickets · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_purchaseTickets(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}/purchase', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/events/{id}/tickets · operationId: event_createTicketType · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_createTicketType(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}/tickets', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/events/{id}/waitlist · operationId: event_joinWaitlist · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_joinWaitlist(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}/waitlist', { method: 'POST', pathParams: { id }, body });
  }

  /** DELETE /api/v1/events/{id}/waitlist · operationId: event_leaveWaitlist · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_leaveWaitlist(id: string): Promise<unknown> {
    return this.client.request('/api/v1/events/{id}/waitlist', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/events/admin/all · operationId: event_adminListEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_adminListEvents(): Promise<unknown> {
    return this.client.request('/api/v1/events/admin/all', { method: 'GET' });
  }

  /** GET /api/v1/events/admin/ticket-cleanup · operationId: event_get_admin_ticket_cleanup · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_get_admin_ticket_cleanup(): Promise<unknown> {
    return this.client.request('/api/v1/events/admin/ticket-cleanup', { method: 'GET' });
  }

  /** POST /api/v1/events/admin/ticket-cleanup/{id}/override · operationId: event_post_admin_ticket_cleanup_id_override · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_post_admin_ticket_cleanup_id_override(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/admin/ticket-cleanup/{id}/override', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/events/admin/ticket-cleanup/summary · operationId: event_get_admin_ticket_cleanup_summary · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_get_admin_ticket_cleanup_summary(): Promise<unknown> {
    return this.client.request('/api/v1/events/admin/ticket-cleanup/summary', { method: 'GET' });
  }

  /** POST /api/v1/events/check-in/scan · operationId: event_checkIn · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_checkIn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/check-in/scan', { method: 'POST', body });
  }

  /** POST /api/v1/events/media · operationId: event_uploadEventCoverImage · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_uploadEventCoverImage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/media', { method: 'POST', body });
  }

  /** GET /api/v1/events/my/tickets · operationId: event_myTickets · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_myTickets(): Promise<unknown> {
    return this.client.request('/api/v1/events/my/tickets', { method: 'GET' });
  }

  /** PUT /api/v1/events/tickets/{id} · operationId: event_updateTicketType · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_updateTicketType(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/events/tickets/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/events/vendor/my · operationId: event_vendorEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async event_vendorEvents(): Promise<unknown> {
    return this.client.request('/api/v1/events/vendor/my', { method: 'GET' });
  }

  /** GET /api/v1/experiments/experiments · operationId: experimentation_listExperiments · requires bearer JWT (tenant scoping server-side via RLS) */
  async experimentation_listExperiments(): Promise<unknown> {
    return this.client.request('/api/v1/experiments/experiments', { method: 'GET' });
  }

  /** POST /api/v1/experiments/experiments · operationId: experimentation_createExperiment · requires bearer JWT (tenant scoping server-side via RLS) */
  async experimentation_createExperiment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/experiments/experiments', { method: 'POST', body });
  }

  /** PATCH /api/v1/experiments/experiments/{id}/status · operationId: experimentation_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async experimentation_updateStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/experiments/experiments/{id}/status', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/experiments/metrics · operationId: experimentation_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
  async experimentation_recordMetric(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/experiments/metrics', { method: 'POST', body });
  }

  /** POST /api/v1/experiments/variants · operationId: experimentation_addVariant · requires bearer JWT (tenant scoping server-side via RLS) */
  async experimentation_addVariant(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/experiments/variants', { method: 'POST', body });
  }

  /** GET /api/v1/external-gift-card-payments/attempts · operationId: externalGiftCardPayment_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_listAttempts(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/attempts', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_listChargebacks · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_listChargebacks(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/chargebacks', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_openChargeback · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_openChargeback(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/chargebacks', { method: 'POST', body });
  }

  /** POST /api/v1/external-gift-card-payments/chargebacks/{id}/resolve · operationId: externalGiftCardPayment_resolveChargeback · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_resolveChargeback(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/chargebacks/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** PATCH /api/v1/external-gift-card-payments/onboarding · operationId: externalGiftCardPayment_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_updateOnboarding(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/onboarding', { method: 'PATCH', body });
  }

  /** GET /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_listPayments · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_listPayments(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_createPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_createPayment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments', { method: 'POST', body });
  }

  /** GET /api/v1/external-gift-card-payments/payments/{id} · operationId: externalGiftCardPayment_getPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_getPayment(id: string): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/external-gift-card-payments/payments/{id}/authorize · operationId: externalGiftCardPayment_authorizePayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_authorizePayment(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments/{id}/authorize', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-card-payments/payments/{id}/cancel · operationId: externalGiftCardPayment_cancelPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_cancelPayment(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-card-payments/payments/{id}/capture · operationId: externalGiftCardPayment_capturePayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_capturePayment(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments/{id}/capture', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-card-payments/payments/{id}/refunds · operationId: externalGiftCardPayment_refundPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_refundPayment(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments/{id}/refunds', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-card-payments/payments/{id}/verify · operationId: externalGiftCardPayment_verifyCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_verifyCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/payments/{id}/verify', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_listSchedules · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_listSchedules(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlement-schedules', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_upsertSchedule · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_upsertSchedule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlement-schedules', { method: 'POST', body });
  }

  /** GET /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_listSettlements(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlements', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_createSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_createSettlement(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlements', { method: 'POST', body });
  }

  /** POST /api/v1/external-gift-card-payments/settlements/{id}/hold · operationId: externalGiftCardPayment_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_holdSettlement(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlements/{id}/hold', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-card-payments/settlements/{id}/release · operationId: externalGiftCardPayment_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_releaseSettlement(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlements/{id}/release', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-card-payments/settlements/{id}/settle · operationId: externalGiftCardPayment_settleSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardPayment_settleSettlement(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-card-payments/settlements/{id}/settle', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/external-gift-cards/admin/monitoring · operationId: externalGiftCardMarketplace_adminMonitoring · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminMonitoring(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/monitoring', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-cards/admin/orders · operationId: externalGiftCardMarketplace_adminOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminOrders(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/orders', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminPricing · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminPricing(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/pricing', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminUpsertPricing · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminUpsertPricing(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/pricing', { method: 'POST', body });
  }

  /** GET /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminProviders(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/providers', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminUpsertProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/providers', { method: 'POST', body });
  }

  /** PUT /api/v1/external-gift-cards/admin/providers/{id}/commercial-approval · operationId: externalGiftCardMarketplace_adminProviderCommercialApproval · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminProviderCommercialApproval(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/providers/{id}/commercial-approval', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-cards/admin/providers/{id}/credentials · operationId: externalGiftCardMarketplace_adminProviderCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminProviderCredentials(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/providers/{id}/credentials', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-cards/admin/providers/{id}/sync · operationId: externalGiftCardMarketplace_adminSyncCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminSyncCatalog(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/providers/{id}/sync', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/external-gift-cards/admin/providers/{id}/test-connection · operationId: externalGiftCardMarketplace_adminTestConnection · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminTestConnection(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/providers/{id}/test-connection', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/external-gift-cards/admin/syncs · operationId: externalGiftCardMarketplace_adminSyncs · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_adminSyncs(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/admin/syncs', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-cards/brands · operationId: externalGiftCardMarketplace_listBrands · public endpoint (no bearer token required) */
  async externalGiftCardMarketplace_listBrands(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/brands', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-cards/catalog · operationId: externalGiftCardMarketplace_listCatalog · public endpoint (no bearer token required) */
  async externalGiftCardMarketplace_listCatalog(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/catalog', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-cards/facets · operationId: externalGiftCardMarketplace_facets · public endpoint (no bearer token required) */
  async externalGiftCardMarketplace_facets(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/facets', { method: 'GET' });
  }

  /** GET /api/v1/external-gift-cards/my-gift-cards · operationId: externalGiftCardMarketplace_myGiftCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_myGiftCards(): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/my-gift-cards', { method: 'GET' });
  }

  /** POST /api/v1/external-gift-cards/orders · operationId: externalGiftCardMarketplace_createOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_createOrder(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/orders', { method: 'POST', body });
  }

  /** GET /api/v1/external-gift-cards/orders/{orderRef} · operationId: externalGiftCardMarketplace_getOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async externalGiftCardMarketplace_getOrder(orderRef: string): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/orders/{orderRef}', { method: 'GET', pathParams: { orderRef } });
  }

  /** GET /api/v1/external-gift-cards/products/{id} · operationId: externalGiftCardMarketplace_getProduct · public endpoint (no bearer token required) */
  async externalGiftCardMarketplace_getProduct(id: string): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/external-gift-cards/products/{id}/quote · operationId: externalGiftCardMarketplace_quote · public endpoint (no bearer token required) */
  async externalGiftCardMarketplace_quote(id: string): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/products/{id}/quote', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/external-gift-cards/webhooks/{provider} · operationId: externalGiftCardMarketplace_webhook · public endpoint (no bearer token required) */
  async externalGiftCardMarketplace_webhook(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/external-gift-cards/webhooks/{provider}', { method: 'POST', pathParams: { provider }, body });
  }

  /** GET /api/v1/feature-flags · operationId: featureFlag_resolveFlags · public endpoint (no bearer token required) */
  async featureFlag_resolveFlags(): Promise<unknown> {
    return this.client.request('/api/v1/feature-flags', { method: 'GET' });
  }

  /** GET /api/v1/feature-flags/admin · operationId: featureFlag_listFlags · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureFlag_listFlags(): Promise<unknown> {
    return this.client.request('/api/v1/feature-flags/admin', { method: 'GET' });
  }

  /** POST /api/v1/feature-flags/admin · operationId: featureFlag_upsertFlag · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureFlag_upsertFlag(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-flags/admin', { method: 'POST', body });
  }

  /** DELETE /api/v1/feature-flags/admin/{key} · operationId: featureFlag_deleteFlag · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureFlag_deleteFlag(key: string): Promise<unknown> {
    return this.client.request('/api/v1/feature-flags/admin/{key}', { method: 'DELETE', pathParams: { key } });
  }

  /** POST /api/v1/feature-management/accessibility-audits · operationId: featureManagement_createAccessibilityAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_createAccessibilityAudit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/accessibility-audits', { method: 'POST', body });
  }

  /** GET /api/v1/feature-management/kill-switches · operationId: featureManagement_listKillSwitches · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_listKillSwitches(): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/kill-switches', { method: 'GET' });
  }

  /** POST /api/v1/feature-management/kill-switches · operationId: featureManagement_killSwitch · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_killSwitch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/kill-switches', { method: 'POST', body });
  }

  /** POST /api/v1/feature-management/rollouts · operationId: featureManagement_createRollout · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_createRollout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/rollouts', { method: 'POST', body });
  }

  /** POST /api/v1/feature-management/rollouts/{id}/complete · operationId: featureManagement_completeRollout · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_completeRollout(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/rollouts/{id}/complete', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/feature-management/rollouts/{id}/start · operationId: featureManagement_startRollout · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_startRollout(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/rollouts/{id}/start', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/feature-management/sustainability/carbon-footprint · operationId: featureManagement_carbonFootprint · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_carbonFootprint(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/sustainability/carbon-footprint', { method: 'POST', body });
  }

  /** GET /api/v1/feature-management/sustainability/metrics · operationId: featureManagement_sustainabilityMetrics · requires bearer JWT (tenant scoping server-side via RLS) */
  async featureManagement_sustainabilityMetrics(): Promise<unknown> {
    return this.client.request('/api/v1/feature-management/sustainability/metrics', { method: 'GET' });
  }

  /** POST /api/v1/financial-crime/aml-monitoring · operationId: financialCrime_monitor · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialCrime_monitor(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/financial-crime/aml-monitoring', { method: 'POST', body });
  }

  /** GET /api/v1/financial-crime/checks · operationId: financialCrime_listChecks · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialCrime_listChecks(): Promise<unknown> {
    return this.client.request('/api/v1/financial-crime/checks', { method: 'GET' });
  }

  /** POST /api/v1/financial-crime/checks · operationId: financialCrime_createCheck · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialCrime_createCheck(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/financial-crime/checks', { method: 'POST', body });
  }

  /** GET /api/v1/financial-events · operationId: financialEvents_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialEvents_listEvents(): Promise<unknown> {
    return this.client.request('/api/v1/financial-events', { method: 'GET' });
  }

  /** GET /api/v1/financial-events/{id} · operationId: financialEvents_getEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialEvents_getEvent(id: string): Promise<unknown> {
    return this.client.request('/api/v1/financial-events/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/financial-events/{id}/replay · operationId: financialEvents_replay · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialEvents_replay(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/financial-events/{id}/replay', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/financial-events/consumers · operationId: financialEvents_consumers · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialEvents_consumers(): Promise<unknown> {
    return this.client.request('/api/v1/financial-events/consumers', { method: 'GET' });
  }

  /** GET /api/v1/financial-events/dashboard · operationId: financialEvents_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async financialEvents_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/financial-events/dashboard', { method: 'GET' });
  }

  /** POST /api/v1/finops/budget-alerts · operationId: finOps_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async finOps_upsertAlert(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/finops/budget-alerts', { method: 'POST', body });
  }

  /** GET /api/v1/finops/costs · operationId: finOps_listCosts · requires bearer JWT (tenant scoping server-side via RLS) */
  async finOps_listCosts(): Promise<unknown> {
    return this.client.request('/api/v1/finops/costs', { method: 'GET' });
  }

  /** POST /api/v1/finops/costs · operationId: finOps_recordCost · requires bearer JWT (tenant scoping server-side via RLS) */
  async finOps_recordCost(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/finops/costs', { method: 'POST', body });
  }

  /** POST /api/v1/finops/forecasts · operationId: finOps_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS) */
  async finOps_upsertForecast(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/finops/forecasts', { method: 'POST', body });
  }

  /** GET /api/v1/flash-sales · operationId: flashSale_listFlashSales · public endpoint (no bearer token required) */
  async flashSale_listFlashSales(): Promise<unknown> {
    return this.client.request('/api/v1/flash-sales', { method: 'GET' });
  }

  /** POST /api/v1/flash-sales · operationId: flashSale_createFlashSale · requires bearer JWT (tenant scoping server-side via RLS) */
  async flashSale_createFlashSale(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flash-sales', { method: 'POST', body });
  }

  /** DELETE /api/v1/flash-sales/{productId} · operationId: flashSale_stopFlashSale · requires bearer JWT (tenant scoping server-side via RLS) */
  async flashSale_stopFlashSale(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/flash-sales/{productId}', { method: 'DELETE', pathParams: { productId } });
  }

  /** GET /api/v1/flights/airlines · operationId: flight_listAirlines · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_listAirlines(): Promise<unknown> {
    return this.client.request('/api/v1/flights/airlines', { method: 'GET' });
  }

  /** GET /api/v1/flights/airlines/{airlineCode}/coverage · operationId: flight_airlineCoverage · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_airlineCoverage(airlineCode: string): Promise<unknown> {
    return this.client.request('/api/v1/flights/airlines/{airlineCode}/coverage', { method: 'GET', pathParams: { airlineCode } });
  }

  /** GET /api/v1/flights/airports · operationId: flight_listAirports · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_listAirports(): Promise<unknown> {
    return this.client.request('/api/v1/flights/airports', { method: 'GET' });
  }

  /** GET /api/v1/flights/bookings · operationId: flight_listBookings · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_listBookings(): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings', { method: 'GET' });
  }

  /** POST /api/v1/flights/bookings · operationId: flight_createBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_createBooking(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings', { method: 'POST', body });
  }

  /** GET /api/v1/flights/bookings/{bookingRef} · operationId: flight_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_getBooking(bookingRef: string): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings/{bookingRef}', { method: 'GET', pathParams: { bookingRef } });
  }

  /** POST /api/v1/flights/bookings/{bookingRef}/cancel · operationId: flight_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_cancelBooking(bookingRef: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings/{bookingRef}/cancel', { method: 'POST', pathParams: { bookingRef }, body });
  }

  /** POST /api/v1/flights/bookings/{bookingRef}/confirm-payment · operationId: flight_confirmPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_confirmPayment(bookingRef: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings/{bookingRef}/confirm-payment', { method: 'POST', pathParams: { bookingRef }, body });
  }

  /** POST /api/v1/flights/bookings/{bookingRef}/pay · operationId: flight_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_initiatePayment(bookingRef: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings/{bookingRef}/pay', { method: 'POST', pathParams: { bookingRef }, body });
  }

  /** POST /api/v1/flights/bookings/{bookingRef}/requests · operationId: flight_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_createRequest(bookingRef: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings/{bookingRef}/requests', { method: 'POST', pathParams: { bookingRef }, body });
  }

  /** GET /api/v1/flights/bookings/{bookingRef}/ticket.pdf · operationId: flight_downloadTicket · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_downloadTicket(bookingRef: string): Promise<unknown> {
    return this.client.request('/api/v1/flights/bookings/{bookingRef}/ticket.pdf', { method: 'GET', pathParams: { bookingRef } });
  }

  /** GET /api/v1/flights/offers/{offerRef} · operationId: flight_getOffer · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_getOffer(offerRef: string): Promise<unknown> {
    return this.client.request('/api/v1/flights/offers/{offerRef}', { method: 'GET', pathParams: { offerRef } });
  }

  /** GET /api/v1/flights/requests · operationId: flight_listRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_listRequests(): Promise<unknown> {
    return this.client.request('/api/v1/flights/requests', { method: 'GET' });
  }

  /** POST /api/v1/flights/search · operationId: flight_search · requires bearer JWT (tenant scoping server-side via RLS) */
  async flight_search(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/flights/search', { method: 'POST', body });
  }

  /** POST /api/v1/food/dishes · operationId: food_createDish · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_createDish(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/food/dishes', { method: 'POST', body });
  }

  /** GET /api/v1/food/kitchen · operationId: food_listKitchenQueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_listKitchenQueue(): Promise<unknown> {
    return this.client.request('/api/v1/food/kitchen', { method: 'GET' });
  }

  /** PUT /api/v1/food/kitchen/{orderId}/advance · operationId: food_advanceKitchenOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_advanceKitchenOrder(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/food/kitchen/{orderId}/advance', { method: 'PUT', pathParams: { orderId }, body });
  }

  /** POST /api/v1/food/menu-categories · operationId: food_createMenuCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_createMenuCategory(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/food/menu-categories', { method: 'POST', body });
  }

  /** GET /api/v1/food/menus · operationId: food_listMyMenus · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_listMyMenus(): Promise<unknown> {
    return this.client.request('/api/v1/food/menus', { method: 'GET' });
  }

  /** POST /api/v1/food/menus · operationId: food_createMenu · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_createMenu(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/food/menus', { method: 'POST', body });
  }

  /** GET /api/v1/food/vendors · operationId: food_listFoodVendors · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_listFoodVendors(): Promise<unknown> {
    return this.client.request('/api/v1/food/vendors', { method: 'GET' });
  }

  /** GET /api/v1/food/vendors/{vendorId}/menu · operationId: food_getVendorMenu · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_getVendorMenu(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/food/vendors/{vendorId}/menu', { method: 'GET', pathParams: { vendorId } });
  }

  /** GET /api/v1/food/vendors/{vendorId}/profile · operationId: food_getFoodVendorProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_getFoodVendorProfile(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/food/vendors/{vendorId}/profile', { method: 'GET', pathParams: { vendorId } });
  }

  /** POST /api/v1/food/vendors/{vendorId}/requests · operationId: food_createFoodRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async food_createFoodRequest(vendorId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/food/vendors/{vendorId}/requests', { method: 'POST', pathParams: { vendorId }, body });
  }

  /** POST /api/v1/forms-builder/forms/from-template · operationId: formsBuilder_createFromTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async formsBuilder_createFromTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/forms-builder/forms/from-template', { method: 'POST', body });
  }

  /** GET /api/v1/forms-builder/templates · operationId: formsBuilder_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
  async formsBuilder_listTemplates(): Promise<unknown> {
    return this.client.request('/api/v1/forms-builder/templates', { method: 'GET' });
  }

  /** POST /api/v1/forms-builder/templates · operationId: formsBuilder_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async formsBuilder_createTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/forms-builder/templates', { method: 'POST', body });
  }

  /** GET /api/v1/forum/categories · operationId: forum_listCategories · public endpoint (no bearer token required) */
  async forum_listCategories(): Promise<unknown> {
    return this.client.request('/api/v1/forum/categories', { method: 'GET' });
  }

  /** POST /api/v1/forum/categories · operationId: forum_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async forum_createCategory(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/forum/categories', { method: 'POST', body });
  }

  /** GET /api/v1/forum/topics · operationId: forum_listTopics · public endpoint (no bearer token required) */
  async forum_listTopics(): Promise<unknown> {
    return this.client.request('/api/v1/forum/topics', { method: 'GET' });
  }

  /** POST /api/v1/forum/topics · operationId: forum_createTopic · requires bearer JWT (tenant scoping server-side via RLS) */
  async forum_createTopic(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/forum/topics', { method: 'POST', body });
  }

  /** GET /api/v1/forum/topics/{id} · operationId: forum_getTopic · public endpoint (no bearer token required) */
  async forum_getTopic(id: string): Promise<unknown> {
    return this.client.request('/api/v1/forum/topics/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/forum/topics/{topicId}/posts · operationId: forum_listPosts · public endpoint (no bearer token required) */
  async forum_listPosts(topicId: string): Promise<unknown> {
    return this.client.request('/api/v1/forum/topics/{topicId}/posts', { method: 'GET', pathParams: { topicId } });
  }

  /** POST /api/v1/forum/topics/{topicId}/posts · operationId: forum_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
  async forum_createPost(topicId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/forum/topics/{topicId}/posts', { method: 'POST', pathParams: { topicId }, body });
  }

  /** GET /api/v1/fraud · operationId: fraud_listFraudAlerts · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_listFraudAlerts(): Promise<unknown> {
    return this.client.request('/api/v1/fraud', { method: 'GET' });
  }

  /** POST /api/v1/fraud/{id}/resolve · operationId: fraud_resolveFraudAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_resolveFraudAlert(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fraud/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/fraud/dashboard/at-risk · operationId: fraud_getAtRiskUsers · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_getAtRiskUsers(): Promise<unknown> {
    return this.client.request('/api/v1/fraud/dashboard/at-risk', { method: 'GET' });
  }

  /** GET /api/v1/fraud/dashboard/breakdown · operationId: fraud_getFraudBreakdown · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_getFraudBreakdown(): Promise<unknown> {
    return this.client.request('/api/v1/fraud/dashboard/breakdown', { method: 'GET' });
  }

  /** GET /api/v1/fraud/dashboard/trend · operationId: fraud_getFraudTrend · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_getFraudTrend(): Promise<unknown> {
    return this.client.request('/api/v1/fraud/dashboard/trend', { method: 'GET' });
  }

  /** PUT /api/v1/fraud/rules/{id} · operationId: fraud_updateFraudRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_updateFraudRule(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fraud/rules/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/fraud/score · operationId: fraud_scoreFraud · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_scoreFraud(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fraud/score', { method: 'POST', body });
  }

  /** GET /api/v1/fraud/stats · operationId: fraud_getFraudStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async fraud_getFraudStats(): Promise<unknown> {
    return this.client.request('/api/v1/fraud/stats', { method: 'GET' });
  }

  /** GET /api/v1/fulfillment/pick-lists · operationId: warehouse_listPicks · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_listPicks(): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/pick-lists', { method: 'GET' });
  }

  /** POST /api/v1/fulfillment/pick-lists · operationId: warehouse_createPick · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_createPick(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/pick-lists', { method: 'POST', body });
  }

  /** PUT /api/v1/fulfillment/pick-lists/{id} · operationId: warehouse_advancePick · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_advancePick(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/pick-lists/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/fulfillment/stock · operationId: warehouse_listStock · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_listStock(): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/stock', { method: 'GET' });
  }

  /** PUT /api/v1/fulfillment/stock · operationId: warehouse_upsertStock · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_upsertStock(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/stock', { method: 'PUT', body });
  }

  /** GET /api/v1/fulfillment/warehouses · operationId: warehouse_listWH · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_listWH(): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/warehouses', { method: 'GET' });
  }

  /** POST /api/v1/fulfillment/warehouses · operationId: warehouse_createWH · requires bearer JWT (tenant scoping server-side via RLS) */
  async warehouse_createWH(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/fulfillment/warehouses', { method: 'POST', body });
  }

  /** POST /api/v1/gift-card-trading/admin/payouts/reconciliation/run · operationId: giftCardTrading_adminReconcileWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminReconcileWithdrawals(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/payouts/reconciliation/run', { method: 'POST', body });
  }

  /** GET /api/v1/gift-card-trading/admin/payouts/withdrawals · operationId: giftCardTrading_adminWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminWithdrawals(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/payouts/withdrawals', { method: 'GET' });
  }

  /** GET /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminProducts · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminProducts(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/products', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminUpsertProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminUpsertProduct(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/products', { method: 'POST', body });
  }

  /** PATCH /api/v1/gift-card-trading/admin/products/{id} · operationId: giftCardTrading_adminUpsertProduct_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminUpsertProduct_2(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/products/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminProviders(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/providers', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminSaveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminSaveProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/providers', { method: 'POST', body });
  }

  /** PATCH /api/v1/gift-card-trading/admin/providers/{id} · operationId: giftCardTrading_adminSaveProvider_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminSaveProvider_2(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/providers/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** PUT /api/v1/gift-card-trading/admin/providers/{id}/secrets · operationId: giftCardTrading_adminProviderSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminProviderSecrets(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/providers/{id}/secrets', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-card-trading/admin/providers/{id}/sync · operationId: giftCardTrading_adminSyncProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminSyncProvider(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/providers/{id}/sync', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-card-trading/admin/providers/{id}/test · operationId: giftCardTrading_adminTestProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminTestProvider(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/providers/{id}/test', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-card-trading/admin/reconciliation · operationId: giftCardTrading_adminReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminReconciliation(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/reconciliation', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/admin/reconciliation/run · operationId: giftCardTrading_adminReconciliation_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminReconciliation_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/reconciliation/run', { method: 'POST', body });
  }

  /** GET /api/v1/gift-card-trading/admin/redemptions · operationId: giftCardTrading_adminRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminRedemptions(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/redemptions', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/admin/redemptions/{id}/transition · operationId: giftCardTrading_adminTransition · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminTransition(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/redemptions/{id}/transition', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminWithdrawalPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawal-policy', { method: 'GET' });
  }

  /** PUT /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminSaveWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminSaveWithdrawalPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawal-policy', { method: 'PUT', body });
  }

  /** POST /api/v1/gift-card-trading/admin/withdrawals/{id}/retry · operationId: giftCardTrading_adminRetryWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminRetryWithdrawal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawals/{id}/retry', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-card-trading/admin/withdrawals/{id}/review · operationId: giftCardTrading_adminReviewWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminReviewWithdrawal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawals/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-card-trading/admin/withdrawals/pause · operationId: giftCardTrading_adminWithdrawalPause · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminWithdrawalPause(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawals/pause', { method: 'POST', body });
  }

  /** POST /api/v1/gift-card-trading/admin/withdrawals/process-now · operationId: giftCardTrading_adminProcessWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminProcessWithdrawals(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawals/process-now', { method: 'POST', body });
  }

  /** GET /api/v1/gift-card-trading/admin/withdrawals/queue · operationId: giftCardTrading_adminWithdrawalQueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminWithdrawalQueue(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawals/queue', { method: 'GET' });
  }

  /** GET /api/v1/gift-card-trading/admin/withdrawals/summary · operationId: giftCardTrading_adminWithdrawalSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_adminWithdrawalSummary(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/admin/withdrawals/summary', { method: 'GET' });
  }

  /** GET /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_myBankAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_myBankAccounts(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/bank-accounts', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_post_payouts_bank_accounts · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_post_payouts_bank_accounts(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/bank-accounts', { method: 'POST', body });
  }

  /** GET /api/v1/gift-card-trading/payouts/banks · operationId: giftCardTrading_banks · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_banks(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/banks', { method: 'GET' });
  }

  /** GET /api/v1/gift-card-trading/payouts/withdrawability · operationId: giftCardTrading_myWithdrawability · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_myWithdrawability(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/withdrawability', { method: 'GET' });
  }

  /** GET /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_myWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_myWithdrawals(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/withdrawals', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_post_payouts_withdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_post_payouts_withdrawals(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/withdrawals', { method: 'POST', body });
  }

  /** POST /api/v1/gift-card-trading/payouts/withdrawals/{id}/verify · operationId: giftCardTrading_verifyWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_verifyWithdrawal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/payouts/withdrawals/{id}/verify', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-card-trading/products · operationId: giftCardTrading_products · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_products(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/products', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/quotes · operationId: giftCardTrading_createQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_createQuote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/quotes', { method: 'POST', body });
  }

  /** GET /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_myRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_myRedemptions(): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/redemptions', { method: 'GET' });
  }

  /** POST /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_submitRedemption · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_submitRedemption(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/redemptions', { method: 'POST', body });
  }

  /** GET /api/v1/gift-card-trading/redemptions/{id} · operationId: giftCardTrading_myRedemption · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_myRedemption(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/redemptions/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-card-trading/webhooks/payouts/{gateway} · operationId: giftCardTrading_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_payoutWebhook(gateway: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/webhooks/payouts/{gateway}', { method: 'POST', pathParams: { gateway }, body });
  }

  /** POST /api/v1/gift-card-trading/webhooks/providers/{provider} · operationId: giftCardTrading_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardTrading_providerWebhook(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-card-trading/webhooks/providers/{provider}', { method: 'POST', pathParams: { provider }, body });
  }

  /** POST /api/v1/gift-cards · operationId: giftCardPublicApi_issue · public endpoint (no bearer token required) */
  async giftCardPublicApi_issue(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/{id} · operationId: giftCardPublicApi_getCard · public endpoint (no bearer token required) */
  async giftCardPublicApi_getCard(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/{id}/balance · operationId: giftCardPublicApi_balance · public endpoint (no bearer token required) */
  async giftCardPublicApi_balance(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/{id}/balance', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/{id}/cancel · operationId: giftCardPublicApi_cancel · public endpoint (no bearer token required) */
  async giftCardPublicApi_cancel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/admin/attempts · operationId: giftCardAdmin_listAttemptsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listAttemptsAdmin(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/attempts', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listBatches(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/batches', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_createBatch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/batches', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/admin/breakage/forecast · operationId: giftCardAdmin_forecastBreakage · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_forecastBreakage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/breakage/forecast', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/admin/breakage/forecasts · operationId: giftCardAdmin_listBreakageForecasts · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listBreakageForecasts(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/breakage/forecasts', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/cards · operationId: giftCardAdmin_listCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listCards(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/cards', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/cards/{id}/cancel · operationId: giftCardAdmin_cancelCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_cancelCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/cards/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/admin/cards/{id}/lock · operationId: giftCardAdmin_lockCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_lockCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/cards/{id}/lock', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/admin/cards/{id}/pin/reset · operationId: giftCardAdmin_resetCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_resetCardPinAdmin(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/cards/{id}/pin/reset', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/admin/cards/{id}/pin/unlock · operationId: giftCardAdmin_unlockCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_unlockCardPinAdmin(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/cards/{id}/pin/unlock', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/admin/cards/{id}/unlock · operationId: giftCardAdmin_unlockCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_unlockCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/cards/{id}/unlock', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_listCorporateIssuances · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listCorporateIssuances(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/corporate-issuances', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_requestCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_requestCorporateIssuance(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/corporate-issuances', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/admin/corporate-issuances/{id}/approve · operationId: giftCardAdmin_approveCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_approveCorporateIssuance(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/corporate-issuances/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/admin/corporate-issuances/{id}/reject · operationId: giftCardAdmin_rejectCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_rejectCorporateIssuance(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/corporate-issuances/{id}/reject', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/admin/corporate-programs/{id}/kyc · operationId: giftCardAdmin_setProgramKyc · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_setProgramKyc(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/corporate-programs/{id}/kyc', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/admin/distributions · operationId: giftCardAdmin_listDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listDistributions(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/distributions', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/distributions/process · operationId: giftCardAdmin_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_processQueuedDistributions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/distributions/process', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId} · operationId: giftCardMerchantNetworkAdmin_issueCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_issueCredentials(onboardingId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId}', { method: 'POST', pathParams: { onboardingId }, body });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/intents · operationId: giftCardMerchantNetworkAdmin_adminListIntents · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_adminListIntents(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/intents', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/ledger · operationId: giftCardMerchantNetworkAdmin_adminListLedger · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_adminListLedger(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/ledger', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/payments · operationId: giftCardMerchantNetworkAdmin_adminListPayments · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_adminListPayments(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/payments', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/reconcile · operationId: giftCardMerchantNetworkAdmin_reconcile · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_reconcile(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/reconcile', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/refunds · operationId: giftCardMerchantNetworkAdmin_adminListRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_adminListRefunds(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/refunds', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/settlements · operationId: giftCardMerchantNetworkAdmin_adminListSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_adminListSettlements(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/settlements', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle · operationId: giftCardMerchantNetworkAdmin_settleMerchantSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_settleMerchantSettlement(settlementId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle', { method: 'POST', pathParams: { settlementId }, body });
  }

  /** GET /api/v1/gift-cards/admin/merchant-network/webhook-events · operationId: giftCardMerchantNetworkAdmin_adminListWebhookEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_adminListWebhookEvents(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/webhook-events', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/merchant-network/webhooks/process · operationId: giftCardMerchantNetworkAdmin_processWebhookQueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardMerchantNetworkAdmin_processWebhookQueue(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/merchant-network/webhooks/process', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_getGiftCardPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/policy', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_updateGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_updateGiftCardPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/policy', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/admin/redemptions · operationId: giftCardAdmin_listRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listRedemptions(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/redemptions', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/security-checks · operationId: giftCardAdmin_listSecurityChecks · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listSecurityChecks(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/security-checks', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/summary · operationId: giftCardAdmin_adminSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_adminSummary(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/summary', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listTemplates(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/templates', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_createTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/templates', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/admin/transfers · operationId: giftCardAdmin_listTransfersAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listTransfersAdmin(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/transfers', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/admin/wallet-redemptions · operationId: giftCardAdmin_listWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_listWalletRedemptionsAdmin(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/wallet-redemptions', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse · operationId: giftCardAdmin_reverseWalletRedemptionAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_reverseWalletRedemptionAdmin(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/admin/wallet-redemptions/reconcile · operationId: giftCardAdmin_reconcileWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardAdmin_reconcileWalletRedemptionsAdmin(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/admin/wallet-redemptions/reconcile', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/ai-recommendations · operationId: giftCardPlatform_createAiRecommendation · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createAiRecommendation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/ai-recommendations', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/analytics · operationId: giftCardPlatform_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listAnalytics(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/analytics', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/analytics · operationId: giftCardPlatform_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_upsertAnalytics(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/analytics', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/batches · operationId: giftCardPlatform_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listBatches(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/batches', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/batches · operationId: giftCardPlatform_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createBatch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/batches', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/cards · operationId: giftCardPlatform_listCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listCards(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/cards/{id}/activate · operationId: giftCardPlatform_activateCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_activateCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/activate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/cards/{id}/balance · operationId: giftCardPlatform_getCardBalance · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_getCardBalance(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/balance', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/cards/{id}/barcode.png · operationId: giftCardPlatform_getCardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_getCardBarcodePng(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/barcode.png', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/cards/{id}/events · operationId: giftCardPlatform_addLifecycleEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_addLifecycleEvent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/events', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/cards/{id}/info · operationId: giftCardPlatform_getCardInfo · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_getCardInfo(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/info', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/cards/{id}/issue · operationId: giftCardPlatform_issueAndDeliver · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_issueAndDeliver(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/issue', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/cards/{id}/pin · operationId: giftCardPlatform_setCardPin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_setCardPin(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/pin', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/cards/{id}/pin/change · operationId: giftCardPlatform_changeCardPin · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_changeCardPin(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/pin/change', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/cards/{id}/qr.png · operationId: giftCardPlatform_getCardQrPng · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_getCardQrPng(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/qr.png', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/cards/{id}/redeem-to-wallet · operationId: giftCardPlatform_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_redeemToWallet(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/redeem-to-wallet', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/cards/{id}/reload · operationId: giftCardPlatform_reloadCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_reloadCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/reload', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/cards/{id}/reloads · operationId: giftCardPlatform_listReloads · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listReloads(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/reloads', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/cards/{id}/transactions · operationId: giftCardPlatform_getCardTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_getCardTransactions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/transactions', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/cards/{id}/transfer · operationId: giftCardPlatform_transferGiftCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_transferGiftCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/{id}/transfer', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/cards/scan · operationId: giftCardPlatform_resolveScannedCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_resolveScannedCard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/cards/scan', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_listCorporatePrograms · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listCorporatePrograms(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/corporate-programs', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_createCorporateProgram · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createCorporateProgram(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/corporate-programs', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/distributions · operationId: giftCardPlatform_createDistribution · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createDistribution(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/distributions', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/distributions/{id}/deliver · operationId: giftCardPlatform_deliverDistribution · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_deliverDistribution(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/distributions/{id}/deliver', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/distributions/process · operationId: giftCardPlatform_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_processQueuedDistributions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/distributions/process', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_listExternalOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listExternalOrders(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/external-orders', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_createExternalOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createExternalOrder(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/external-orders', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/external-orders/{id}/settle · operationId: giftCardPlatform_settleExternalOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_settleExternalOrder(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/external-orders/{id}/settle', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/listings · operationId: giftCardPlatform_listListings · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listListings(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/listings', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/listings · operationId: giftCardPlatform_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createListing(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/listings', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/mine · operationId: giftCardPlatform_listMyCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listMyCards(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/mine', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_listOnboardings · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listOnboardings(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/onboardings', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_createOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createOnboarding(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/onboardings', { method: 'POST', body });
  }

  /** PATCH /api/v1/gift-cards/onboardings/{id}/status · operationId: giftCardPlatform_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_updateOnboarding(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/onboardings/{id}/status', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/payments/{intentId} · operationId: giftCardMerchantPayments_getPaymentStatus · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_getPaymentStatus(intentId: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/{intentId}', { method: 'GET', pathParams: { intentId } });
  }

  /** POST /api/v1/gift-cards/payments/{intentId}/capture · operationId: giftCardMerchantPayments_capturePayment · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_capturePayment(intentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/{intentId}/capture', { method: 'POST', pathParams: { intentId }, body });
  }

  /** POST /api/v1/gift-cards/payments/{intentId}/void · operationId: giftCardMerchantPayments_voidAuthorization · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_voidAuthorization(intentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/{intentId}/void', { method: 'POST', pathParams: { intentId }, body });
  }

  /** POST /api/v1/gift-cards/payments/authorize · operationId: giftCardMerchantPayments_authorizePayment · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_authorizePayment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/authorize', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_listMyIntents · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_listMyIntents(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/intents', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_createIntent · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_createIntent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/intents', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/payments/payments · operationId: giftCardMerchantPayments_listMyPayments · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_listMyPayments(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/payments', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/payments/payments/{paymentId}/refund · operationId: giftCardMerchantPayments_refundPayment · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_refundPayment(paymentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/payments/{paymentId}/refund', { method: 'POST', pathParams: { paymentId }, body });
  }

  /** GET /api/v1/gift-cards/payments/webhook-events · operationId: giftCardMerchantPayments_listMyWebhookEvents · public endpoint (no bearer token required) */
  async giftCardMerchantPayments_listMyWebhookEvents(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/payments/webhook-events', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/policy · operationId: giftCardPlatform_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_getGiftCardPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/policy', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/providers · operationId: giftCardPlatform_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listProviders(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/providers', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/providers · operationId: giftCardPlatform_registerProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_registerProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/providers', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/redeem · operationId: giftCardPublicApi_redeem · public endpoint (no bearer token required) */
  async giftCardPublicApi_redeem(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/redeem', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/redemptions · operationId: giftCardPlatform_redeem · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_redeem(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/redemptions', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/redemptions/{reference}/reverse · operationId: giftCardPublicApi_reverse · public endpoint (no bearer token required) */
  async giftCardPublicApi_reverse(reference: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/redemptions/{reference}/reverse', { method: 'POST', pathParams: { reference }, body });
  }

  /** POST /api/v1/gift-cards/sandbox/test-cards · operationId: giftCardPublicApi_sandboxTestCards · public endpoint (no bearer token required) */
  async giftCardPublicApi_sandboxTestCards(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/sandbox/test-cards', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/security-checks · operationId: giftCardPlatform_runSecurityCheck · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_runSecurityCheck(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/security-checks', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/admin/cards · operationId: giftCardStore_adminCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminCards(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/cards', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/store/admin/cards/{id} · operationId: giftCardStore_adminCardDetail · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminCardDetail(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/cards/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/store/admin/cards/{id}/cancel · operationId: giftCardStore_adminCancel · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminCancel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/cards/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/store/admin/cards/{id}/reveal · operationId: giftCardStore_adminReveal · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminReveal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/cards/{id}/reveal', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/store/admin/cards/{id}/suspend · operationId: giftCardStore_adminSuspend · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminSuspend(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/cards/{id}/suspend', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/store/admin/cards/{id}/unsuspend · operationId: giftCardStore_adminUnsuspend · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminUnsuspend(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/cards/{id}/unsuspend', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/store/admin/catalogue · operationId: giftCardStore_adminCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminCatalogue(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/catalogue', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/store/admin/catalogue/seed · operationId: giftCardStore_adminSeedCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminSeedCatalogue(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/catalogue/seed', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/store/admin/denominations · operationId: giftCardStore_adminCreateDenomination · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminCreateDenomination(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/denominations', { method: 'POST', body });
  }

  /** PATCH /api/v1/gift-cards/store/admin/denominations/{id} · operationId: giftCardStore_adminUpdateDenomination · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminUpdateDenomination(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/denominations/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/store/admin/denominations/refresh · operationId: giftCardStore_adminRefreshDenominationLadders · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminRefreshDenominationLadders(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/denominations/refresh', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminGetDesign · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminGetDesign(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/design', { method: 'GET' });
  }

  /** PUT /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminUpdateDesign · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminUpdateDesign(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/design', { method: 'PUT', body });
  }

  /** GET /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminFxStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminFxStatus(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/fx', { method: 'GET' });
  }

  /** PUT /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminUpdateFxConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminUpdateFxConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/fx', { method: 'PUT', body });
  }

  /** POST /api/v1/gift-cards/store/admin/fx-policies · operationId: giftCardStore_adminUpsertFxPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminUpsertFxPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/fx-policies', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/store/admin/fx/refresh · operationId: giftCardStore_adminRefreshFxRates · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminRefreshFxRates(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/fx/refresh', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/admin/orders · operationId: giftCardStore_adminOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminOrders(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/orders', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/store/admin/regions · operationId: giftCardStore_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_adminUpsertRegion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/admin/regions', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/cards/{id} · operationId: giftCardStore_cardPackage · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_cardPackage(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/store/cards/{id}/back.png · operationId: giftCardStore_cardBackPng · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_cardBackPng(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}/back.png', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/store/cards/{id}/barcode.png · operationId: giftCardStore_cardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_cardBarcodePng(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}/barcode.png', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/store/cards/{id}/front.png · operationId: giftCardStore_cardFrontPng · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_cardFrontPng(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}/front.png', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/store/cards/{id}/qr.png · operationId: giftCardStore_cardQrPng · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_cardQrPng(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}/qr.png', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/gift-cards/store/cards/{id}/redeem-to-wallet · operationId: giftCardStore_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_redeemToWallet(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}/redeem-to-wallet', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/store/cards/{id}/reveal · operationId: giftCardStore_revealCardCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_revealCardCredentials(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/cards/{id}/reveal', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/store/catalogue · operationId: giftCardStore_getCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_getCatalogue(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/catalogue', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/store/claim · operationId: giftCardStore_claim · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_claim(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/claim', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/designs/{id}/back.png · operationId: giftCardStore_getDesignPreviewBack · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_getDesignPreviewBack(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/designs/{id}/back.png', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/store/designs/{id}/front.png · operationId: giftCardStore_getDesignPreviewFront · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_getDesignPreviewFront(id: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/designs/{id}/front.png', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/gift-cards/store/mine · operationId: giftCardStore_myCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_myCards(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/mine', { method: 'GET' });
  }

  /** GET /api/v1/gift-cards/store/orders/{orderId} · operationId: giftCardStore_purchaseByOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_purchaseByOrder(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/orders/{orderId}', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/gift-cards/store/orders/{orderId}/receipt · operationId: giftCardStore_orderReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_orderReceipt(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/orders/{orderId}/receipt', { method: 'GET', pathParams: { orderId } });
  }

  /** POST /api/v1/gift-cards/store/purchase · operationId: giftCardStore_purchase · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_purchase(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/purchase', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/store/quote · operationId: giftCardStore_quote · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_quote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/quote', { method: 'POST', body });
  }

  /** POST /api/v1/gift-cards/store/redeem-code-to-wallet · operationId: giftCardStore_redeemCodeToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_redeemCodeToWallet(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/redeem-code-to-wallet', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/themes · operationId: giftCardStore_getThemeLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_getThemeLibrary(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/themes', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/store/verify · operationId: giftCardStore_verifyCardByReferencePost · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_verifyCardByReferencePost(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/verify', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/store/verify/{reference} · operationId: giftCardStore_verifyCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_verifyCard(reference: string): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/verify/{reference}', { method: 'GET', pathParams: { reference } });
  }

  /** POST /api/v1/gift-cards/store/webhooks/payment · operationId: giftCardStore_webhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardStore_webhook(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/store/webhooks/payment', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/templates · operationId: giftCardPlatform_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listTemplates(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/templates', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/templates · operationId: giftCardPlatform_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_createTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/templates', { method: 'POST', body });
  }

  /** GET /api/v1/gift-cards/transactions · operationId: giftCardPublicApi_transactions · public endpoint (no bearer token required) */
  async giftCardPublicApi_transactions(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/transactions', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/transfers/{id}/accept · operationId: giftCardPlatform_acceptTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_acceptTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/transfers/{id}/accept', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/gift-cards/transfers/{id}/decline · operationId: giftCardPlatform_declineTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_declineTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/transfers/{id}/decline', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/gift-cards/transfers/mine · operationId: giftCardPlatform_listMyTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
  async giftCardPlatform_listMyTransfers(): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/transfers/mine', { method: 'GET' });
  }

  /** POST /api/v1/gift-cards/validate · operationId: giftCardPublicApi_validateCard · public endpoint (no bearer token required) */
  async giftCardPublicApi_validateCard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/gift-cards/validate', { method: 'POST', body });
  }

  /** GET /api/v1/global-readiness/scores · operationId: globalReadiness_listScores · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalReadiness_listScores(): Promise<unknown> {
    return this.client.request('/api/v1/global-readiness/scores', { method: 'GET' });
  }

  /** POST /api/v1/global-readiness/scores · operationId: globalReadiness_upsertScore · requires bearer JWT (tenant scoping server-side via RLS) */
  async globalReadiness_upsertScore(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/global-readiness/scores', { method: 'POST', body });
  }

  /** GET /api/v1/governance-charter/bodies · operationId: governanceCharter_listBodies · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceCharter_listBodies(): Promise<unknown> {
    return this.client.request('/api/v1/governance-charter/bodies', { method: 'GET' });
  }

  /** POST /api/v1/governance-charter/bodies · operationId: governanceCharter_createBody · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceCharter_createBody(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-charter/bodies', { method: 'POST', body });
  }

  /** GET /api/v1/governance-charter/bodies/{bodyId}/members · operationId: governanceCharter_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceCharter_listMembers(bodyId: string): Promise<unknown> {
    return this.client.request('/api/v1/governance-charter/bodies/{bodyId}/members', { method: 'GET', pathParams: { bodyId } });
  }

  /** POST /api/v1/governance-charter/members · operationId: governanceCharter_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceCharter_addMember(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-charter/members', { method: 'POST', body });
  }

  /** GET /api/v1/governance-repository/checklists · operationId: governanceRepository_listChecklists · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_listChecklists(): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/checklists', { method: 'GET' });
  }

  /** POST /api/v1/governance-repository/checklists · operationId: governanceRepository_createChecklist · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_createChecklist(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/checklists', { method: 'POST', body });
  }

  /** GET /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_listSchemas · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_listSchemas(): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/metadata-schemas', { method: 'GET' });
  }

  /** POST /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_createSchema · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_createSchema(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/metadata-schemas', { method: 'POST', body });
  }

  /** GET /api/v1/governance-repository/policies · operationId: governanceRepository_listPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_listPolicies(): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/policies', { method: 'GET' });
  }

  /** POST /api/v1/governance-repository/policies · operationId: governanceRepository_createPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_createPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/policies', { method: 'POST', body });
  }

  /** GET /api/v1/governance-repository/risks · operationId: governanceRepository_listRisks · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_listRisks(): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/risks', { method: 'GET' });
  }

  /** POST /api/v1/governance-repository/risks · operationId: governanceRepository_createRisk · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_createRisk(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/risks', { method: 'POST', body });
  }

  /** GET /api/v1/governance-repository/sops · operationId: governanceRepository_listSops · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_listSops(): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/sops', { method: 'GET' });
  }

  /** POST /api/v1/governance-repository/sops · operationId: governanceRepository_createSop · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_createSop(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/sops', { method: 'POST', body });
  }

  /** GET /api/v1/governance-repository/technology-radar · operationId: governanceRepository_listRadar · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_listRadar(): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/technology-radar', { method: 'GET' });
  }

  /** POST /api/v1/governance-repository/technology-radar · operationId: governanceRepository_addRadar · requires bearer JWT (tenant scoping server-side via RLS) */
  async governanceRepository_addRadar(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/governance-repository/technology-radar', { method: 'POST', body });
  }

  /** GET /api/v1/government-services/agencies · operationId: governmentCatalogue_get_agencies · public endpoint (no bearer token required) */
  async governmentCatalogue_get_agencies(): Promise<unknown> {
    return this.client.request('/api/v1/government-services/agencies', { method: 'GET' });
  }

  /** GET /api/v1/government-services/categories · operationId: governmentCatalogue_get_categories · public endpoint (no bearer token required) */
  async governmentCatalogue_get_categories(): Promise<unknown> {
    return this.client.request('/api/v1/government-services/categories', { method: 'GET' });
  }

  /** POST /api/v1/government-services/notifications/{provider} · operationId: governmentCatalogue_post_notifications_provider · public endpoint (no bearer token required) */
  async governmentCatalogue_post_notifications_provider(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/government-services/notifications/{provider}', { method: 'POST', pathParams: { provider }, body });
  }

  /** GET /api/v1/government-services/payments · operationId: governmentCatalogue_get_payments · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentCatalogue_get_payments(): Promise<unknown> {
    return this.client.request('/api/v1/government-services/payments', { method: 'GET' });
  }

  /** GET /api/v1/government-services/payments/{id} · operationId: governmentCatalogue_get_payments_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentCatalogue_get_payments_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/government-services/payments/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/government-services/payments/{id}/verifications · operationId: governmentCatalogue_get_payments_id_verifications · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentCatalogue_get_payments_id_verifications(id: string): Promise<unknown> {
    return this.client.request('/api/v1/government-services/payments/{id}/verifications', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/government-services/payments/{id}/verify · operationId: governmentCatalogue_post_payments_id_verify · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentCatalogue_post_payments_id_verify(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/government-services/payments/{id}/verify', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/government-services/payments/initiate · operationId: governmentCatalogue_post_payments_initiate · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentCatalogue_post_payments_initiate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/government-services/payments/initiate', { method: 'POST', body });
  }

  /** GET /api/v1/government-services/provider/readiness · operationId: governmentProvider_get_readiness · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentProvider_get_readiness(): Promise<unknown> {
    return this.client.request('/api/v1/government-services/provider/readiness', { method: 'GET' });
  }

  /** POST /api/v1/government-services/provider/sync · operationId: governmentProvider_post_sync · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentProvider_post_sync(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/government-services/provider/sync', { method: 'POST', body });
  }

  /** GET /api/v1/government-services/services · operationId: governmentCatalogue_get_services · public endpoint (no bearer token required) */
  async governmentCatalogue_get_services(): Promise<unknown> {
    return this.client.request('/api/v1/government-services/services', { method: 'GET' });
  }

  /** GET /api/v1/government-services/services/{id} · operationId: governmentCatalogue_get_services_id · public endpoint (no bearer token required) */
  async governmentCatalogue_get_services_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/government-services/services/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/government/procurement · operationId: governmentEdition_createProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentEdition_createProcurement(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/government/procurement', { method: 'POST', body });
  }

  /** POST /api/v1/government/public-tenders · operationId: governmentEdition_createPublicTender · requires bearer JWT (tenant scoping server-side via RLS) */
  async governmentEdition_createPublicTender(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/government/public-tenders', { method: 'POST', body });
  }

  /** GET /api/v1/i18n/translation-jobs · operationId: i18nPlatform_listJobs · requires bearer JWT (tenant scoping server-side via RLS) */
  async i18nPlatform_listJobs(): Promise<unknown> {
    return this.client.request('/api/v1/i18n/translation-jobs', { method: 'GET' });
  }

  /** POST /api/v1/i18n/translation-jobs · operationId: i18nPlatform_createJob · requires bearer JWT (tenant scoping server-side via RLS) */
  async i18nPlatform_createJob(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/i18n/translation-jobs', { method: 'POST', body });
  }

  /** GET /api/v1/i18n/translation-memories · operationId: i18nPlatform_listMemories · requires bearer JWT (tenant scoping server-side via RLS) */
  async i18nPlatform_listMemories(): Promise<unknown> {
    return this.client.request('/api/v1/i18n/translation-memories', { method: 'GET' });
  }

  /** POST /api/v1/i18n/translation-memories · operationId: i18nPlatform_storeMemory · requires bearer JWT (tenant scoping server-side via RLS) */
  async i18nPlatform_storeMemory(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/i18n/translation-memories', { method: 'POST', body });
  }

  /** GET /api/v1/identity-verification/attempts · operationId: identityVerification_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
  async identityVerification_listAttempts(): Promise<unknown> {
    return this.client.request('/api/v1/identity-verification/attempts', { method: 'GET' });
  }

  /** POST /api/v1/identity-verification/attempts · operationId: identityVerification_createAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
  async identityVerification_createAttempt(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/identity-verification/attempts', { method: 'POST', body });
  }

  /** POST /api/v1/identity-verification/documents · operationId: identityVerification_attachDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async identityVerification_attachDocument(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/identity-verification/documents', { method: 'POST', body });
  }

  /** GET /api/v1/identity-verification/providers · operationId: identityVerification_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async identityVerification_listProviders(): Promise<unknown> {
    return this.client.request('/api/v1/identity-verification/providers', { method: 'GET' });
  }

  /** POST /api/v1/identity-verification/providers · operationId: identityVerification_registerProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async identityVerification_registerProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/identity-verification/providers', { method: 'POST', body });
  }

  /** POST /api/v1/innovation-lab/betas · operationId: innovationLab_createBeta · requires bearer JWT (tenant scoping server-side via RLS) */
  async innovationLab_createBeta(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/innovation-lab/betas', { method: 'POST', body });
  }

  /** POST /api/v1/innovation-lab/betas/{id}/join · operationId: innovationLab_joinBeta · requires bearer JWT (tenant scoping server-side via RLS) */
  async innovationLab_joinBeta(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/innovation-lab/betas/{id}/join', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/innovation-lab/projects · operationId: innovationLab_listProjects · requires bearer JWT (tenant scoping server-side via RLS) */
  async innovationLab_listProjects(): Promise<unknown> {
    return this.client.request('/api/v1/innovation-lab/projects', { method: 'GET' });
  }

  /** POST /api/v1/innovation-lab/projects · operationId: innovationLab_createProject · requires bearer JWT (tenant scoping server-side via RLS) */
  async innovationLab_createProject(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/innovation-lab/projects', { method: 'POST', body });
  }

  /** POST /api/v1/innovation-lab/projects/{id}/stage · operationId: innovationLab_advanceStage · requires bearer JWT (tenant scoping server-side via RLS) */
  async innovationLab_advanceStage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/innovation-lab/projects/{id}/stage', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/installments/{productId}/plans · operationId: installment_createPlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async installment_createPlan(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/installments/{productId}/plans', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/installments/my/plans · operationId: installment_listPlans · requires bearer JWT (tenant scoping server-side via RLS) */
  async installment_listPlans(): Promise<unknown> {
    return this.client.request('/api/v1/installments/my/plans', { method: 'GET' });
  }

  /** POST /api/v1/installments/plans/{planId}/payoff · operationId: installment_payoff · requires bearer JWT (tenant scoping server-side via RLS) */
  async installment_payoff(planId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/installments/plans/{planId}/payoff', { method: 'POST', pathParams: { planId }, body });
  }

  /** POST /api/v1/installments/schedules/{scheduleId}/pay · operationId: installment_pay · requires bearer JWT (tenant scoping server-side via RLS) */
  async installment_pay(scheduleId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/installments/schedules/{scheduleId}/pay', { method: 'POST', pathParams: { scheduleId }, body });
  }

  /** POST /api/v1/integration-gateway/adrs · operationId: integrationGateway_createAdr · requires bearer JWT (tenant scoping server-side via RLS) */
  async integrationGateway_createAdr(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integration-gateway/adrs', { method: 'POST', body });
  }

  /** POST /api/v1/integration-gateway/gateways · operationId: integrationGateway_createGateway · requires bearer JWT (tenant scoping server-side via RLS) */
  async integrationGateway_createGateway(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integration-gateway/gateways', { method: 'POST', body });
  }

  /** GET /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_listConnectors · requires bearer JWT (tenant scoping server-side via RLS) */
  async integrationMarketplace_listConnectors(): Promise<unknown> {
    return this.client.request('/api/v1/integration-marketplace/connectors', { method: 'GET' });
  }

  /** POST /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_registerConnector · requires bearer JWT (tenant scoping server-side via RLS) */
  async integrationMarketplace_registerConnector(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integration-marketplace/connectors', { method: 'POST', body });
  }

  /** GET /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS) */
  async integrationMarketplace_listInstallations(): Promise<unknown> {
    return this.client.request('/api/v1/integration-marketplace/installations', { method: 'GET' });
  }

  /** POST /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_installConnector · requires bearer JWT (tenant scoping server-side via RLS) */
  async integrationMarketplace_installConnector(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integration-marketplace/installations', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/telegram/account/link · operationId: telegram_completeAccountLink · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_completeAccountLink(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/account/link', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/telegram/admin/analytics · operationId: telegram_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_analytics(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/analytics', { method: 'GET' });
  }

  /** GET /api/v1/integrations/telegram/admin/config · operationId: telegram_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_getConfig(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/config', { method: 'GET' });
  }

  /** POST /api/v1/integrations/telegram/admin/config · operationId: telegram_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_updateConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/config', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/telegram/admin/disconnect · operationId: telegram_disconnect · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_disconnect(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/disconnect', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/telegram/admin/health · operationId: telegram_health · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_health(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/health', { method: 'GET' });
  }

  /** POST /api/v1/integrations/telegram/admin/set-webhook · operationId: telegram_setWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_setWebhook(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/set-webhook', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/telegram/admin/test-connection · operationId: telegram_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_testConnection(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/test-connection', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/telegram/admin/usage · operationId: telegram_usage · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_usage(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/admin/usage', { method: 'GET' });
  }

  /** POST /api/v1/integrations/telegram/checkout/resume · operationId: telegram_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_resumeCheckout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/checkout/resume', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/telegram/mini-app/session · operationId: telegram_miniAppSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_miniAppSession(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/mini-app/session', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/telegram/vendor/config · operationId: telegram_vendorTelegramConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_vendorTelegramConfig(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/vendor/config', { method: 'GET' });
  }

  /** POST /api/v1/integrations/telegram/webhook · operationId: telegram_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_webhookEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/telegram/webhook', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/windels/admin/health · operationId: windels_health · requires bearer JWT (tenant scoping server-side via RLS) */
  async windels_health(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/admin/health', { method: 'GET' });
  }

  /** GET /api/v1/integrations/windels/admin/profile · operationId: windels_profile · requires bearer JWT (tenant scoping server-side via RLS) */
  async windels_profile(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/admin/profile', { method: 'GET' });
  }

  /** POST /api/v1/integrations/windels/admin/register · operationId: windels_registerService · requires bearer JWT (tenant scoping server-side via RLS) */
  async windels_registerService(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/admin/register', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/windels/admin/replay · operationId: windels_replayEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async windels_replayEvents(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/admin/replay', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/windels/admin/webhook · operationId: windels_configureWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async windels_configureWebhook(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/admin/webhook', { method: 'POST', body });
  }

  /** POST /api/v1/integrations/windels/auth/token · operationId: windels_serviceToken · public endpoint (no bearer token required) */
  async windels_serviceToken(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/auth/token', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/windels/cart · operationId: windels_cart · public endpoint (no bearer token required) */
  async windels_cart(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/cart', { method: 'GET' });
  }

  /** DELETE /api/v1/integrations/windels/cart · operationId: windels_cartClear · public endpoint (no bearer token required) */
  async windels_cartClear(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/cart', { method: 'DELETE' });
  }

  /** POST /api/v1/integrations/windels/cart/items · operationId: windels_cartAdd · public endpoint (no bearer token required) */
  async windels_cartAdd(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/cart/items', { method: 'POST', body });
  }

  /** PATCH /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartUpdate · public endpoint (no bearer token required) */
  async windels_cartUpdate(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/cart/items/{productId}', { method: 'PATCH', pathParams: { productId }, body });
  }

  /** DELETE /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartRemove · public endpoint (no bearer token required) */
  async windels_cartRemove(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/cart/items/{productId}', { method: 'DELETE', pathParams: { productId } });
  }

  /** GET /api/v1/integrations/windels/catalog/products/{id} · operationId: windels_productDetail · public endpoint (no bearer token required) */
  async windels_productDetail(id: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/catalog/products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/integrations/windels/catalog/products/{id}/inventory · operationId: windels_inventory · public endpoint (no bearer token required) */
  async windels_inventory(id: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/catalog/products/{id}/inventory', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/integrations/windels/catalog/search · operationId: windels_search · public endpoint (no bearer token required) */
  async windels_search(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/catalog/search', { method: 'GET' });
  }

  /** POST /api/v1/integrations/windels/checkout · operationId: windels_checkoutCreate · public endpoint (no bearer token required) */
  async windels_checkoutCreate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/checkout', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/windels/checkout/{orderId} · operationId: windels_checkoutGet · public endpoint (no bearer token required) */
  async windels_checkoutGet(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/checkout/{orderId}', { method: 'GET', pathParams: { orderId } });
  }

  /** POST /api/v1/integrations/windels/checkout/{orderId}/refresh · operationId: windels_checkoutRefresh · public endpoint (no bearer token required) */
  async windels_checkoutRefresh(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/checkout/{orderId}/refresh', { method: 'POST', pathParams: { orderId }, body });
  }

  /** GET /api/v1/integrations/windels/customer/context · operationId: windels_customerContext · public endpoint (no bearer token required) */
  async windels_customerContext(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/customer/context', { method: 'GET' });
  }

  /** POST /api/v1/integrations/windels/gift-cards/apply · operationId: windels_giftApply · public endpoint (no bearer token required) */
  async windels_giftApply(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/gift-cards/apply', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/windels/gift-cards/transactions · operationId: windels_giftTransactions · public endpoint (no bearer token required) */
  async windels_giftTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/gift-cards/transactions', { method: 'GET' });
  }

  /** GET /api/v1/integrations/windels/gift-cards/validate · operationId: windels_giftValidate · public endpoint (no bearer token required) */
  async windels_giftValidate(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/gift-cards/validate', { method: 'GET' });
  }

  /** GET /api/v1/integrations/windels/orders · operationId: windels_orders · public endpoint (no bearer token required) */
  async windels_orders(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/orders', { method: 'GET' });
  }

  /** GET /api/v1/integrations/windels/orders/{orderId} · operationId: windels_orderDetail · public endpoint (no bearer token required) */
  async windels_orderDetail(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/orders/{orderId}', { method: 'GET', pathParams: { orderId } });
  }

  /** POST /api/v1/integrations/windels/orders/{orderId}/cancel · operationId: windels_orderCancel · public endpoint (no bearer token required) */
  async windels_orderCancel(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/orders/{orderId}/cancel', { method: 'POST', pathParams: { orderId }, body });
  }

  /** GET /api/v1/integrations/windels/orders/{orderId}/items · operationId: windels_orderItems · public endpoint (no bearer token required) */
  async windels_orderItems(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/orders/{orderId}/items', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/integrations/windels/orders/{orderId}/status · operationId: windels_orderStatus · public endpoint (no bearer token required) */
  async windels_orderStatus(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/orders/{orderId}/status', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/integrations/windels/orders/{orderId}/tracking · operationId: windels_tracking · public endpoint (no bearer token required) */
  async windels_tracking(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/orders/{orderId}/tracking', { method: 'GET', pathParams: { orderId } });
  }

  /** POST /api/v1/integrations/windels/payment/initiate · operationId: windels_paymentInitiate · public endpoint (no bearer token required) */
  async windels_paymentInitiate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/payment/initiate', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/windels/payment/methods · operationId: windels_paymentMethods · public endpoint (no bearer token required) */
  async windels_paymentMethods(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/payment/methods', { method: 'GET' });
  }

  /** GET /api/v1/integrations/windels/payment/status · operationId: windels_paymentStatus · public endpoint (no bearer token required) */
  async windels_paymentStatus(): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/payment/status', { method: 'GET' });
  }

  /** POST /api/v1/integrations/windels/refunds · operationId: windels_refundRequest · public endpoint (no bearer token required) */
  async windels_refundRequest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/refunds', { method: 'POST', body });
  }

  /** GET /api/v1/integrations/windels/refunds/{orderId} · operationId: windels_refundStatus · public endpoint (no bearer token required) */
  async windels_refundStatus(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/integrations/windels/refunds/{orderId}', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/intelligence/adr · operationId: intelligence_listAdrs · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_listAdrs(): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/adr', { method: 'GET' });
  }

  /** POST /api/v1/intelligence/adr · operationId: intelligence_createAdr · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_createAdr(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/adr', { method: 'POST', body });
  }

  /** GET /api/v1/intelligence/calendar/events · operationId: intelligence_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_listEvents(): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/calendar/events', { method: 'GET' });
  }

  /** POST /api/v1/intelligence/calendar/events · operationId: intelligence_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_createEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/calendar/events', { method: 'POST', body });
  }

  /** GET /api/v1/intelligence/forms · operationId: intelligence_listForms · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_listForms(): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/forms', { method: 'GET' });
  }

  /** POST /api/v1/intelligence/forms · operationId: intelligence_createForm · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_createForm(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/forms', { method: 'POST', body });
  }

  /** POST /api/v1/intelligence/forms/{formId}/submit · operationId: intelligence_submitForm · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_submitForm(formId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/forms/{formId}/submit', { method: 'POST', pathParams: { formId }, body });
  }

  /** GET /api/v1/intelligence/secrets · operationId: intelligence_listSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_listSecrets(): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/secrets', { method: 'GET' });
  }

  /** POST /api/v1/intelligence/secrets · operationId: intelligence_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
  async intelligence_storeSecret(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/intelligence/secrets', { method: 'POST', body });
  }

  /** GET /api/v1/invoices · operationId: invoice_listInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_listInvoices(): Promise<unknown> {
    return this.client.request('/api/v1/invoices', { method: 'GET' });
  }

  /** POST /api/v1/invoices · operationId: invoice_createInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_createInvoice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/invoices', { method: 'POST', body });
  }

  /** GET /api/v1/invoices/{id} · operationId: invoice_getInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_getInvoice(id: string): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/invoices/{id} · operationId: invoice_updateInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_updateInvoice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/invoices/{id}/cancel · operationId: invoice_cancelInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_cancelInvoice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/invoices/{id}/issue · operationId: invoice_issueInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_issueInvoice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}/issue', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/invoices/{id}/pdf · operationId: invoice_downloadInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_downloadInvoicePdf(id: string): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}/pdf', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/invoices/{id}/receipt · operationId: invoice_getInvoiceReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_getInvoiceReceipt(id: string): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}/receipt', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/invoices/{id}/refund · operationId: invoice_refundInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_refundInvoice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}/refund', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/invoices/{id}/send · operationId: invoice_sendInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async invoice_sendInvoice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/invoices/{id}/send', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/knowledge-graph/edges · operationId: knowledgeGraph_createEdge · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeGraph_createEdge(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/knowledge-graph/edges', { method: 'POST', body });
  }

  /** GET /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_listNodes · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeGraph_listNodes(): Promise<unknown> {
    return this.client.request('/api/v1/knowledge-graph/nodes', { method: 'GET' });
  }

  /** POST /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_createNode · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeGraph_createNode(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/knowledge-graph/nodes', { method: 'POST', body });
  }

  /** GET /api/v1/knowledge-graph/search · operationId: knowledgeGraph_search · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeGraph_search(): Promise<unknown> {
    return this.client.request('/api/v1/knowledge-graph/search', { method: 'GET' });
  }

  /** GET /api/v1/learning-kb/assessments · operationId: knowledgeLearning_listAssessments · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeLearning_listAssessments(): Promise<unknown> {
    return this.client.request('/api/v1/learning-kb/assessments', { method: 'GET' });
  }

  /** POST /api/v1/learning-kb/assessments · operationId: knowledgeLearning_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeLearning_createAssessment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/learning-kb/assessments', { method: 'POST', body });
  }

  /** POST /api/v1/learning-kb/assessments/{id}/attempt · operationId: knowledgeLearning_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeLearning_recordAttempt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/learning-kb/assessments/{id}/attempt', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_listTutorials · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeLearning_listTutorials(): Promise<unknown> {
    return this.client.request('/api/v1/learning-kb/tutorials', { method: 'GET' });
  }

  /** POST /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_createTutorial · requires bearer JWT (tenant scoping server-side via RLS) */
  async knowledgeLearning_createTutorial(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/learning-kb/tutorials', { method: 'POST', body });
  }

  /** POST /api/v1/learning/assessments · operationId: learningPlatform_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
  async learningPlatform_createAssessment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/learning/assessments', { method: 'POST', body });
  }

  /** POST /api/v1/learning/paths · operationId: learningPlatform_createPath · requires bearer JWT (tenant scoping server-side via RLS) */
  async learningPlatform_createPath(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/learning/paths', { method: 'POST', body });
  }

  /** POST /api/v1/legal/accept/{documentId} · operationId: legal_acceptDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_acceptDocument(documentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/legal/accept/{documentId}', { method: 'POST', pathParams: { documentId }, body });
  }

  /** GET /api/v1/legal/acceptance · operationId: legal_getAcceptanceStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_getAcceptanceStatus(): Promise<unknown> {
    return this.client.request('/api/v1/legal/acceptance', { method: 'GET' });
  }

  /** GET /api/v1/legal/admin/data-requests · operationId: legal_listAllDataRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_listAllDataRequests(): Promise<unknown> {
    return this.client.request('/api/v1/legal/admin/data-requests', { method: 'GET' });
  }

  /** PUT /api/v1/legal/admin/data-requests/{id}/fulfill · operationId: legal_fulfillDataRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_fulfillDataRequest(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/legal/admin/data-requests/{id}/fulfill', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/legal/admin/documents · operationId: legal_listAllDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_listAllDocuments(): Promise<unknown> {
    return this.client.request('/api/v1/legal/admin/documents', { method: 'GET' });
  }

  /** POST /api/v1/legal/admin/documents · operationId: legal_publishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_publishDocument(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/legal/admin/documents', { method: 'POST', body });
  }

  /** GET /api/v1/legal/data-requests · operationId: legal_listMyDataRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_listMyDataRequests(): Promise<unknown> {
    return this.client.request('/api/v1/legal/data-requests', { method: 'GET' });
  }

  /** POST /api/v1/legal/data-requests · operationId: legal_createDataRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_createDataRequest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/legal/data-requests', { method: 'POST', body });
  }

  /** GET /api/v1/legal/documents · operationId: legal_listPublicDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_listPublicDocuments(): Promise<unknown> {
    return this.client.request('/api/v1/legal/documents', { method: 'GET' });
  }

  /** GET /api/v1/legal/documents/{type} · operationId: legal_getActiveDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_getActiveDocument(type: string): Promise<unknown> {
    return this.client.request('/api/v1/legal/documents/{type}', { method: 'GET', pathParams: { type } });
  }

  /** GET /api/v1/legal/export-my-data · operationId: legal_exportMyData · requires bearer JWT (tenant scoping server-side via RLS) */
  async legal_exportMyData(): Promise<unknown> {
    return this.client.request('/api/v1/legal/export-my-data', { method: 'GET' });
  }

  /** POST /api/v1/licensing/activations · operationId: licensing_post_activations · signed installation request only (installation signing not included in the generic client) */
  async licensing_post_activations(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/activations', { method: 'POST', body });
  }

  /** POST /api/v1/licensing/activations/{activationId}/deactivate · operationId: licensing_post_activations_activationId_deactivate · owner JWT or signed installation request (installation signing not included in the generic client) */
  async licensing_post_activations_activationId_deactivate(activationId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/activations/{activationId}/deactivate', { method: 'POST', pathParams: { activationId }, body });
  }

  /** GET /api/v1/licensing/admin/branding · operationId: licensing_get_admin_branding · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_branding(query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/branding', { method: 'GET', query });
  }

  /** POST /api/v1/licensing/admin/branding/{id} · operationId: licensing_post_admin_branding_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_branding_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/branding/{id}', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/admin/licenses · operationId: licensing_get_admin_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_licenses(query?: { "pendingActivity"?: string | number | boolean, "pendingUsage"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses', { method: 'GET', query });
  }

  /** POST /api/v1/licensing/admin/licenses/{id}/actions · operationId: licensing_post_admin_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_licenses_id_actions(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/actions', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/admin/licenses/{id}/activations · operationId: licensing_get_admin_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_licenses_id_activations(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/activations', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset · operationId: licensing_post_admin_licenses_id_activations_activationId_reset · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_licenses_id_activations_activationId_reset(id: string, activationId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset', { method: 'POST', pathParams: { id, activationId }, body });
  }

  /** POST /api/v1/licensing/admin/licenses/{id}/activity-review · operationId: licensing_post_admin_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_licenses_id_activity_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/activity-review', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/licensing/admin/licenses/{id}/compliance · operationId: licensing_post_admin_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_licenses_id_compliance(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/compliance', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/admin/licenses/{id}/events · operationId: licensing_get_admin_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_licenses_id_events(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/events', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/licensing/admin/licenses/{id}/extensions · operationId: licensing_post_admin_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_licenses_id_extensions(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/extensions', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_get_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_licenses_id_payments(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/payments', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_post_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_licenses_id_payments(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/licenses/{id}/payments', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/admin/reports · operationId: licensing_get_admin_reports · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_reports(query: { "format"?: string | number | boolean, "from": string | number | boolean, "to": string | number | boolean, "productId"?: string | number | boolean, "sellerId"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/reports', { method: 'GET', query });
  }

  /** GET /api/v1/licensing/admin/support-ratings · operationId: licensing_get_admin_support_ratings · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_admin_support_ratings(query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/support-ratings', { method: 'GET', query });
  }

  /** POST /api/v1/licensing/admin/support-ratings/{ticketId} · operationId: licensing_post_admin_support_ratings_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_admin_support_ratings_ticketId(ticketId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/admin/support-ratings/{ticketId}', { method: 'POST', pathParams: { ticketId }, body });
  }

  /** POST /api/v1/licensing/downloads · operationId: licensing_post_downloads · owner JWT or signed installation request (installation signing not included in the generic client) */
  async licensing_post_downloads(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/downloads', { method: 'POST', body });
  }

  /** POST /api/v1/licensing/downloads/consume · operationId: licensing_post_downloads_consume · owner JWT or signed installation request (installation signing not included in the generic client) */
  async licensing_post_downloads_consume(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/downloads/consume', { method: 'POST', body });
  }

  /** POST /api/v1/licensing/installations/check · operationId: licensing_post_installations_check · signed installation request only (installation signing not included in the generic client) */
  async licensing_post_installations_check(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/installations/check', { method: 'POST', body });
  }

  /** GET /api/v1/licensing/me/agreements · operationId: licensing_get_me_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_agreements(query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/agreements', { method: 'GET', query });
  }

  /** POST /api/v1/licensing/me/agreements · operationId: licensing_post_me_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_agreements(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/agreements', { method: 'POST', body });
  }

  /** GET /api/v1/licensing/me/licenses · operationId: licensing_get_me_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_licenses(query?: { "view"?: string | number | boolean, "cursor"?: string | number | boolean, "orderId"?: string | number | boolean, "q"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses', { method: 'GET', query });
  }

  /** GET /api/v1/licensing/me/licenses/{id}/activations · operationId: licensing_get_me_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_licenses_id_activations(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/activations', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/activity-review · operationId: licensing_post_me_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_activity_review(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/activity-review', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/compliance · operationId: licensing_post_me_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_compliance(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/compliance', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/me/licenses/{id}/downloads · operationId: licensing_get_me_licenses_id_downloads · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_licenses_id_downloads(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/downloads', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/pairings · operationId: licensing_post_me_licenses_id_pairings · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_pairings(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/pairings', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_get_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_licenses_id_renewals(id: string, query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/renewals', { method: 'GET', pathParams: { id }, query });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_post_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_renewals(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/renewals', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/reveal · operationId: licensing_post_me_licenses_id_reveal · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_reveal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/reveal', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/rotate · operationId: licensing_post_me_licenses_id_rotate · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_rotate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/rotate', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/licensing/me/licenses/{id}/support-mandate · operationId: licensing_post_me_licenses_id_support_mandate · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_licenses_id_support_mandate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/support-mandate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/me/licenses/{id}/versions · operationId: licensing_get_me_licenses_id_versions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_licenses_id_versions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/licenses/{id}/versions', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/licensing/me/managed-products · operationId: licensing_get_me_managed_products · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_managed_products(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/managed-products', { method: 'GET' });
  }

  /** GET /api/v1/licensing/me/products/{productId}/guides · operationId: licensing_get_me_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_products_productId_guides(productId: string, query?: { "before"?: string | number | boolean, "licenseId"?: string | number | boolean, "edition"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/products/{productId}/guides', { method: 'GET', pathParams: { productId }, query });
  }

  /** GET /api/v1/licensing/me/team-seats · operationId: licensing_get_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_team_seats(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/team-seats', { method: 'GET' });
  }

  /** POST /api/v1/licensing/me/team-seats · operationId: licensing_post_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_team_seats(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/team-seats', { method: 'POST', body });
  }

  /** GET /api/v1/licensing/me/transfers · operationId: licensing_get_me_transfers · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_me_transfers(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/transfers', { method: 'GET' });
  }

  /** POST /api/v1/licensing/me/transfers · operationId: licensing_post_me_transfers · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_me_transfers(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/me/transfers', { method: 'POST', body });
  }

  /** GET /api/v1/licensing/products/{productId}/guides · operationId: licensing_get_products_productId_guides · public endpoint (no bearer token required) */
  async licensing_get_products_productId_guides(productId: string, query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/products/{productId}/guides', { method: 'GET', pathParams: { productId }, query });
  }

  /** GET /api/v1/licensing/products/{productId}/plans · operationId: licensing_get_products_productId_plans · public endpoint (no bearer token required) */
  async licensing_get_products_productId_plans(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/products/{productId}/plans', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/licensing/products/{productId}/support-ratings · operationId: licensing_get_products_productId_support_ratings · public endpoint (no bearer token required) */
  async licensing_get_products_productId_support_ratings(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/products/{productId}/support-ratings', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/licensing/public/verify · operationId: licensing_post_public_verify · public endpoint (no bearer token required) */
  async licensing_post_public_verify(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/public/verify', { method: 'POST', body });
  }

  /** GET /api/v1/licensing/tickets · operationId: licensing_get_tickets · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_tickets(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/tickets', { method: 'GET' });
  }

  /** GET /api/v1/licensing/tickets/{ticketId} · operationId: licensing_get_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_tickets_ticketId(ticketId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/tickets/{ticketId}', { method: 'GET', pathParams: { ticketId } });
  }

  /** POST /api/v1/licensing/tickets/{ticketId}/attachments · operationId: licensing_post_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_tickets_ticketId_attachments(ticketId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/tickets/{ticketId}/attachments', { method: 'POST', pathParams: { ticketId } });
  }

  /** POST /api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_tickets_ticketId_attachments_attachmentId_access(ticketId: string, attachmentId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access', { method: 'POST', pathParams: { ticketId, attachmentId } });
  }

  /** POST /api/v1/licensing/tickets/{ticketId}/rating · operationId: licensing_post_tickets_ticketId_rating · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_tickets_ticketId_rating(ticketId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/tickets/{ticketId}/rating', { method: 'POST', pathParams: { ticketId }, body });
  }

  /** POST /api/v1/licensing/tickets/{ticketId}/replies · operationId: licensing_post_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_tickets_ticketId_replies(ticketId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/tickets/{ticketId}/replies', { method: 'POST', pathParams: { ticketId }, body });
  }

  /** POST /api/v1/licensing/updates/check · operationId: licensing_post_updates_check · signed installation request only (installation signing not included in the generic client) */
  async licensing_post_updates_check(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/updates/check', { method: 'POST', body });
  }

  /** GET /api/v1/licensing/vendor/licenses · operationId: licensing_get_vendor_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_licenses(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/licenses', { method: 'GET' });
  }

  /** POST /api/v1/licensing/vendor/licenses/{id}/actions · operationId: licensing_post_vendor_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_licenses_id_actions(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/licenses/{id}/actions', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/licensing/vendor/licenses/{id}/activations · operationId: licensing_get_vendor_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_licenses_id_activations(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/licenses/{id}/activations', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/licensing/vendor/licenses/{id}/events · operationId: licensing_get_vendor_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_licenses_id_events(id: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/licenses/{id}/events', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/licensing/vendor/licenses/{id}/extensions · operationId: licensing_post_vendor_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_licenses_id_extensions(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/licenses/{id}/extensions', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/licensing/vendor/plans/{planId}/revisions · operationId: licensing_post_vendor_plans_planId_revisions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_plans_planId_revisions(planId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/plans/{planId}/revisions', { method: 'POST', pathParams: { planId }, body });
  }

  /** POST /api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state · operationId: licensing_post_vendor_plans_planId_revisions_revision_state · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_plans_planId_revisions_revision_state(planId: string, revision: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state', { method: 'POST', pathParams: { planId, revision }, body });
  }

  /** GET /api/v1/licensing/vendor/products · operationId: licensing_get_vendor_products · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products', { method: 'GET' });
  }

  /** GET /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_get_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products_productId_agreements(productId: string, query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/agreements', { method: 'GET', pathParams: { productId }, query });
  }

  /** POST /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_post_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_products_productId_agreements(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/agreements', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_get_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products_productId_branding(productId: string, query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/branding', { method: 'GET', pathParams: { productId }, query });
  }

  /** POST /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_post_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_products_productId_branding(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/branding', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_get_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products_productId_guides(productId: string, query?: { "before"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/guides', { method: 'GET', pathParams: { productId }, query });
  }

  /** POST /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_post_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_products_productId_guides(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/guides', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_get_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products_productId_plans(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/plans', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_post_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_products_productId_plans(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/plans', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_get_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products_productId_versions(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/versions', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_post_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_products_productId_versions(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/versions', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_get_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_products_productId_webhooks(productId: string, query?: { "before"?: string | number | boolean, "failed"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/webhooks', { method: 'GET', pathParams: { productId }, query });
  }

  /** POST /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_post_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_products_productId_webhooks(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/products/{productId}/webhooks', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/licensing/vendor/reports · operationId: licensing_get_vendor_reports · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_reports(query: { "format"?: string | number | boolean, "from": string | number | boolean, "to": string | number | boolean, "productId"?: string | number | boolean, "sellerId"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/reports', { method: 'GET', query });
  }

  /** GET /api/v1/licensing/vendor/tickets · operationId: licensing_get_vendor_tickets · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_tickets(): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/tickets', { method: 'GET' });
  }

  /** GET /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_get_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_get_vendor_tickets_ticketId(ticketId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/tickets/{ticketId}', { method: 'GET', pathParams: { ticketId } });
  }

  /** PATCH /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_patch_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_patch_vendor_tickets_ticketId(ticketId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/tickets/{ticketId}', { method: 'PATCH', pathParams: { ticketId }, body });
  }

  /** POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments · operationId: licensing_post_vendor_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_tickets_ticketId_attachments(ticketId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/tickets/{ticketId}/attachments', { method: 'POST', pathParams: { ticketId } });
  }

  /** POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access(ticketId: string, attachmentId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access', { method: 'POST', pathParams: { ticketId, attachmentId } });
  }

  /** POST /api/v1/licensing/vendor/tickets/{ticketId}/replies · operationId: licensing_post_vendor_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_tickets_ticketId_replies(ticketId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/tickets/{ticketId}/replies', { method: 'POST', pathParams: { ticketId }, body });
  }

  /** PUT /api/v1/licensing/vendor/versions/{versionId}/package · operationId: licensing_put_vendor_versions_versionId_package · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_put_vendor_versions_versionId_package(versionId: string): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/versions/{versionId}/package', { method: 'PUT', pathParams: { versionId } });
  }

  /** POST /api/v1/licensing/vendor/versions/{versionId}/publish · operationId: licensing_post_vendor_versions_versionId_publish · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_versions_versionId_publish(versionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/versions/{versionId}/publish', { method: 'POST', pathParams: { versionId }, body });
  }

  /** POST /api/v1/licensing/vendor/versions/{versionId}/restore · operationId: licensing_post_vendor_versions_versionId_restore · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_versions_versionId_restore(versionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/versions/{versionId}/restore', { method: 'POST', pathParams: { versionId }, body });
  }

  /** POST /api/v1/licensing/vendor/versions/{versionId}/withdraw · operationId: licensing_post_vendor_versions_versionId_withdraw · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_vendor_versions_versionId_withdraw(versionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/vendor/versions/{versionId}/withdraw', { method: 'POST', pathParams: { versionId }, body });
  }

  /** POST /api/v1/licensing/verify · operationId: licensing_post_verify · requires bearer JWT (tenant scoping server-side via RLS) */
  async licensing_post_verify(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/licensing/verify', { method: 'POST', body });
  }

  /** GET /api/v1/livestreams · operationId: livestream_listStreams · public endpoint (no bearer token required) */
  async livestream_listStreams(): Promise<unknown> {
    return this.client.request('/api/v1/livestreams', { method: 'GET' });
  }

  /** POST /api/v1/livestreams · operationId: livestream_createStream · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_createStream(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/livestreams', { method: 'POST', body });
  }

  /** GET /api/v1/livestreams/{id} · operationId: livestream_getStream · public endpoint (no bearer token required) */
  async livestream_getStream(id: string): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/livestreams/{id} · operationId: livestream_updateStream · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_updateStream(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/livestreams/{id}/chat · operationId: livestream_getStreamChat · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_getStreamChat(id: string): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}/chat', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/livestreams/{id}/chat/join · operationId: livestream_joinStreamChat · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_joinStreamChat(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}/chat/join', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/livestreams/{id}/end · operationId: livestream_endStream · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_endStream(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}/end', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/livestreams/{id}/ingest · operationId: livestream_getStreamIngest · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_getStreamIngest(id: string): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}/ingest', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/livestreams/{id}/start · operationId: livestream_startStream · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_startStream(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}/start', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/livestreams/{id}/view · operationId: livestream_recordStreamView · public endpoint (no bearer token required) */
  async livestream_recordStreamView(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/{id}/view', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/livestreams/vendor/my · operationId: livestream_vendorStreams · requires bearer JWT (tenant scoping server-side via RLS) */
  async livestream_vendorStreams(): Promise<unknown> {
    return this.client.request('/api/v1/livestreams/vendor/my', { method: 'GET' });
  }

  /** GET /api/v1/localization/context · operationId: localization_context · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_context(): Promise<unknown> {
    return this.client.request('/api/v1/localization/context', { method: 'GET' });
  }

  /** GET /api/v1/localization/countries · operationId: localization_countries · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_countries(): Promise<unknown> {
    return this.client.request('/api/v1/localization/countries', { method: 'GET' });
  }

  /** GET /api/v1/localization/currencies · operationId: localization_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_listCurrencies(): Promise<unknown> {
    return this.client.request('/api/v1/localization/currencies', { method: 'GET' });
  }

  /** GET /api/v1/localization/display-currencies · operationId: localization_displayCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_displayCurrencies(): Promise<unknown> {
    return this.client.request('/api/v1/localization/display-currencies', { method: 'GET' });
  }

  /** POST /api/v1/localization/fx · operationId: localization_upsertFx · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_upsertFx(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/localization/fx', { method: 'POST', body });
  }

  /** GET /api/v1/localization/fx/convert · operationId: localization_convert · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_convert(): Promise<unknown> {
    return this.client.request('/api/v1/localization/fx/convert', { method: 'GET' });
  }

  /** GET /api/v1/localization/holidays · operationId: localization_holidays · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_holidays(): Promise<unknown> {
    return this.client.request('/api/v1/localization/holidays', { method: 'GET' });
  }

  /** GET /api/v1/localization/languages · operationId: localization_listLanguages · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_listLanguages(): Promise<unknown> {
    return this.client.request('/api/v1/localization/languages', { method: 'GET' });
  }

  /** POST /api/v1/localization/languages · operationId: localization_createLanguage · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_createLanguage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/localization/languages', { method: 'POST', body });
  }

  /** POST /api/v1/localization/prices · operationId: localization_prices · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_prices(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/localization/prices', { method: 'POST', body });
  }

  /** GET /api/v1/localization/rates/health · operationId: localization_ratesHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_ratesHealth(): Promise<unknown> {
    return this.client.request('/api/v1/localization/rates/health', { method: 'GET' });
  }

  /** GET /api/v1/localization/restrictions/{country}/{type} · operationId: localization_checkRestriction · requires bearer JWT (tenant scoping server-side via RLS) */
  async localization_checkRestriction(country: string, type: string): Promise<unknown> {
    return this.client.request('/api/v1/localization/restrictions/{country}/{type}', { method: 'GET', pathParams: { country, type } });
  }

  /** GET /api/v1/locations/admin/analytics · operationId: location_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_analytics(): Promise<unknown> {
    return this.client.request('/api/v1/locations/admin/analytics', { method: 'GET' });
  }

  /** POST /api/v1/locations/admin/countries · operationId: location_adminUpsertCountry · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_adminUpsertCountry(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/locations/admin/countries', { method: 'POST', body });
  }

  /** PUT /api/v1/locations/admin/countries/{iso2}/{field} · operationId: location_adminToggleCountry · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_adminToggleCountry(iso2: string, field: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/locations/admin/countries/{iso2}/{field}', { method: 'PUT', pathParams: { iso2, field }, body });
  }

  /** GET /api/v1/locations/countries · operationId: location_listCountries · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_listCountries(): Promise<unknown> {
    return this.client.request('/api/v1/locations/countries', { method: 'GET' });
  }

  /** GET /api/v1/locations/countries/{countryId}/states · operationId: location_listStates · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_listStates(countryId: string): Promise<unknown> {
    return this.client.request('/api/v1/locations/countries/{countryId}/states', { method: 'GET', pathParams: { countryId } });
  }

  /** GET /api/v1/locations/defaults · operationId: location_getMyDefaults · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_getMyDefaults(): Promise<unknown> {
    return this.client.request('/api/v1/locations/defaults', { method: 'GET' });
  }

  /** PUT /api/v1/locations/defaults · operationId: location_updateMyDefaults · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_updateMyDefaults(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/locations/defaults', { method: 'PUT', body });
  }

  /** GET /api/v1/locations/detect · operationId: location_detect · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_detect(): Promise<unknown> {
    return this.client.request('/api/v1/locations/detect', { method: 'GET' });
  }

  /** GET /api/v1/locations/geo/status · operationId: location_geoStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_geoStatus(): Promise<unknown> {
    return this.client.request('/api/v1/locations/geo/status', { method: 'GET' });
  }

  /** GET /api/v1/locations/products/{productId}/display · operationId: location_getDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_getDisplayLocations(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/locations/products/{productId}/display', { method: 'GET', pathParams: { productId } });
  }

  /** PUT /api/v1/locations/products/{productId}/display · operationId: location_setDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_setDisplayLocations(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/locations/products/{productId}/display', { method: 'PUT', pathParams: { productId }, body });
  }

  /** GET /api/v1/locations/products/{productId}/region-pricing · operationId: location_getRegionPricing · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_getRegionPricing(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/locations/products/{productId}/region-pricing', { method: 'GET', pathParams: { productId } });
  }

  /** PUT /api/v1/locations/products/{productId}/shipping · operationId: location_setShippingLocations · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_setShippingLocations(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/locations/products/{productId}/shipping', { method: 'PUT', pathParams: { productId }, body });
  }

  /** POST /api/v1/locations/region-pricing · operationId: location_setRegionPricing · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_setRegionPricing(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/locations/region-pricing', { method: 'POST', body });
  }

  /** GET /api/v1/locations/resolve · operationId: location_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_resolve(): Promise<unknown> {
    return this.client.request('/api/v1/locations/resolve', { method: 'GET' });
  }

  /** GET /api/v1/locations/reverse · operationId: location_reverse · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_reverse(): Promise<unknown> {
    return this.client.request('/api/v1/locations/reverse', { method: 'GET' });
  }

  /** GET /api/v1/locations/search · operationId: location_search · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_search(): Promise<unknown> {
    return this.client.request('/api/v1/locations/search', { method: 'GET' });
  }

  /** GET /api/v1/locations/states/{stateId}/cities · operationId: location_listCities · requires bearer JWT (tenant scoping server-side via RLS) */
  async location_listCities(stateId: string): Promise<unknown> {
    return this.client.request('/api/v1/locations/states/{stateId}/cities', { method: 'GET', pathParams: { stateId } });
  }

  /** GET /api/v1/logistics/couriers · operationId: logisticsNetwork_listCouriers · requires bearer JWT (tenant scoping server-side via RLS) */
  async logisticsNetwork_listCouriers(): Promise<unknown> {
    return this.client.request('/api/v1/logistics/couriers', { method: 'GET' });
  }

  /** POST /api/v1/logistics/couriers · operationId: logisticsNetwork_createCourier · requires bearer JWT (tenant scoping server-side via RLS) */
  async logisticsNetwork_createCourier(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/logistics/couriers', { method: 'POST', body });
  }

  /** POST /api/v1/logistics/routes · operationId: logisticsNetwork_createRoute · requires bearer JWT (tenant scoping server-side via RLS) */
  async logisticsNetwork_createRoute(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/logistics/routes', { method: 'POST', body });
  }

  /** GET /api/v1/low-code/apps · operationId: lowCode_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
  async lowCode_listApps(): Promise<unknown> {
    return this.client.request('/api/v1/low-code/apps', { method: 'GET' });
  }

  /** POST /api/v1/low-code/apps · operationId: lowCode_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
  async lowCode_createApp(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/low-code/apps', { method: 'POST', body });
  }

  /** POST /api/v1/low-code/endpoints · operationId: lowCode_addEndpoint · requires bearer JWT (tenant scoping server-side via RLS) */
  async lowCode_addEndpoint(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/low-code/endpoints', { method: 'POST', body });
  }

  /** POST /api/v1/low-code/objects · operationId: lowCode_addObject · requires bearer JWT (tenant scoping server-side via RLS) */
  async lowCode_addObject(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/low-code/objects', { method: 'POST', body });
  }

  /** POST /api/v1/low-code/pages · operationId: lowCode_addPage · requires bearer JWT (tenant scoping server-side via RLS) */
  async lowCode_addPage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/low-code/pages', { method: 'POST', body });
  }

  /** GET /api/v1/loyalty/account · operationId: loyalty_getAccount · requires bearer JWT (tenant scoping server-side via RLS) */
  async loyalty_getAccount(): Promise<unknown> {
    return this.client.request('/api/v1/loyalty/account', { method: 'GET' });
  }

  /** POST /api/v1/loyalty/redeem · operationId: loyalty_redeem · requires bearer JWT (tenant scoping server-side via RLS) */
  async loyalty_redeem(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/loyalty/redeem', { method: 'POST', body });
  }

  /** GET /api/v1/loyalty/transactions · operationId: loyalty_listTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async loyalty_listTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/loyalty/transactions', { method: 'GET' });
  }

  /** GET /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_listReviewCases · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceGovernance_listReviewCases(): Promise<unknown> {
    return this.client.request('/api/v1/marketplace-governance/review-cases', { method: 'GET' });
  }

  /** POST /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_createReviewCase · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceGovernance_createReviewCase(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplace-governance/review-cases', { method: 'POST', body });
  }

  /** POST /api/v1/marketplace-governance/review-cases/{id}/resolve · operationId: marketplaceGovernance_resolveReviewCase · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceGovernance_resolveReviewCase(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplace-governance/review-cases/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/marketplace/rfq · operationId: marketplaceRfq_adminListRfqs · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_adminListRfqs(): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq', { method: 'GET' });
  }

  /** POST /api/v1/marketplace/rfq · operationId: marketplaceRfq_createRfq · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_createRfq(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq', { method: 'POST', body });
  }

  /** GET /api/v1/marketplace/rfq/{id} · operationId: marketplaceRfq_getRfq · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_getRfq(id: string): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/marketplace/rfq/{id}/close · operationId: marketplaceRfq_closeRfq · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_closeRfq(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq/{id}/close', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/marketplace/rfq/{id}/quotes · operationId: marketplaceRfq_submitQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_submitQuote(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq/{id}/quotes', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/marketplace/rfq/mine · operationId: marketplaceRfq_myRfqs · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_myRfqs(): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq/mine', { method: 'GET' });
  }

  /** POST /api/v1/marketplace/rfq/quotes/{quoteId}/accept · operationId: marketplaceRfq_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_acceptQuote(quoteId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq/quotes/{quoteId}/accept', { method: 'POST', pathParams: { quoteId }, body });
  }

  /** GET /api/v1/marketplace/rfq/quotes/mine · operationId: marketplaceRfq_myQuotes · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceRfq_myQuotes(): Promise<unknown> {
    return this.client.request('/api/v1/marketplace/rfq/quotes/mine', { method: 'GET' });
  }

  /** GET /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_listMarketplaces · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceFederation_listMarketplaces(): Promise<unknown> {
    return this.client.request('/api/v1/marketplaces/marketplaces', { method: 'GET' });
  }

  /** POST /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_createMarketplace · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceFederation_createMarketplace(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplaces/marketplaces', { method: 'POST', body });
  }

  /** POST /api/v1/marketplaces/marketplaces/{id}/regions · operationId: marketplaceFederation_addRegion · requires bearer JWT (tenant scoping server-side via RLS) */
  async marketplaceFederation_addRegion(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/marketplaces/marketplaces/{id}/regions', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/master-data/duplicates · operationId: masterData_listDuplicates · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_listDuplicates(): Promise<unknown> {
    return this.client.request('/api/v1/master-data/duplicates', { method: 'GET' });
  }

  /** POST /api/v1/master-data/duplicates · operationId: masterData_recordDuplicate · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_recordDuplicate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/master-data/duplicates', { method: 'POST', body });
  }

  /** POST /api/v1/master-data/merge-requests · operationId: masterData_createMerge · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_createMerge(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/master-data/merge-requests', { method: 'POST', body });
  }

  /** POST /api/v1/master-data/merge-requests/{id}/approve · operationId: masterData_approveMerge · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_approveMerge(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/master-data/merge-requests/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/master-data/quality · operationId: masterData_updateQuality · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_updateQuality(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/master-data/quality', { method: 'POST', body });
  }

  /** GET /api/v1/master-data/records · operationId: masterData_listRecords · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_listRecords(): Promise<unknown> {
    return this.client.request('/api/v1/master-data/records', { method: 'GET' });
  }

  /** POST /api/v1/master-data/records · operationId: masterData_createRecord · requires bearer JWT (tenant scoping server-side via RLS) */
  async masterData_createRecord(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/master-data/records', { method: 'POST', body });
  }

  /** GET /api/v1/maturity/assessments · operationId: maturityModel_listAssessments · requires bearer JWT (tenant scoping server-side via RLS) */
  async maturityModel_listAssessments(): Promise<unknown> {
    return this.client.request('/api/v1/maturity/assessments', { method: 'GET' });
  }

  /** POST /api/v1/maturity/assessments · operationId: maturityModel_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
  async maturityModel_createAssessment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/maturity/assessments', { method: 'POST', body });
  }

  /** GET /api/v1/maturity/dimensions · operationId: maturityModel_listDimensions · requires bearer JWT (tenant scoping server-side via RLS) */
  async maturityModel_listDimensions(): Promise<unknown> {
    return this.client.request('/api/v1/maturity/dimensions', { method: 'GET' });
  }

  /** POST /api/v1/maturity/dimensions · operationId: maturityModel_upsertDimension · requires bearer JWT (tenant scoping server-side via RLS) */
  async maturityModel_upsertDimension(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/maturity/dimensions', { method: 'POST', body });
  }

  /** GET /api/v1/mobility/catalog · operationId: mobility_get_catalog · public endpoint (no bearer token required) */
  async mobility_get_catalog(): Promise<unknown> {
    return this.client.request('/api/v1/mobility/catalog', { method: 'GET' });
  }

  /** GET /api/v1/mobility/categories · operationId: mobility_get_categories · public endpoint (no bearer token required) */
  async mobility_get_categories(): Promise<unknown> {
    return this.client.request('/api/v1/mobility/categories', { method: 'GET' });
  }

  /** GET /api/v1/mobility/listings · operationId: mobility_get_listings · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobility_get_listings(): Promise<unknown> {
    return this.client.request('/api/v1/mobility/listings', { method: 'GET' });
  }

  /** POST /api/v1/mobility/listings · operationId: mobility_post_listings · requires bearer JWT (tenant scoping server-side via RLS) */
  async mobility_post_listings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/mobility/listings', { method: 'POST', body });
  }

  /** GET /api/v1/mobility/products/{id} · operationId: mobility_get_products_id · public endpoint (no bearer token required) */
  async mobility_get_products_id(id: string): Promise<unknown> {
    return this.client.request('/api/v1/mobility/products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/mobility/search · operationId: mobility_get_search · public endpoint (no bearer token required) */
  async mobility_get_search(): Promise<unknown> {
    return this.client.request('/api/v1/mobility/search', { method: 'GET' });
  }

  /** GET /api/v1/monetization/admin/banners · operationId: monetization_adminListBanners · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_adminListBanners(): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/banners', { method: 'GET' });
  }

  /** POST /api/v1/monetization/admin/banners · operationId: monetization_createBanner · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_createBanner(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/banners', { method: 'POST', body });
  }

  /** DELETE /api/v1/monetization/admin/banners/{id} · operationId: monetization_deleteBanner · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_deleteBanner(id: string): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/banners/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/monetization/admin/promotions · operationId: monetization_adminListCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_adminListCards(): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions', { method: 'GET' });
  }

  /** POST /api/v1/monetization/admin/promotions · operationId: monetization_createCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_createCard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions', { method: 'POST', body });
  }

  /** PUT /api/v1/monetization/admin/promotions/{id} · operationId: monetization_updateCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_updateCard(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** DELETE /api/v1/monetization/admin/promotions/{id} · operationId: monetization_removeCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_removeCard(id: string): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/monetization/admin/promotions/media · operationId: monetization_uploadCardImage · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_uploadCardImage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions/media', { method: 'POST', body });
  }

  /** PUT /api/v1/monetization/admin/promotions/order · operationId: monetization_reorderCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_reorderCards(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions/order', { method: 'PUT', body });
  }

  /** GET /api/v1/monetization/admin/promotions/preview · operationId: monetization_previewCards · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_previewCards(): Promise<unknown> {
    return this.client.request('/api/v1/monetization/admin/promotions/preview', { method: 'GET' });
  }

  /** GET /api/v1/monetization/banners · operationId: monetization_listBanners · public endpoint (no bearer token required) */
  async monetization_listBanners(): Promise<unknown> {
    return this.client.request('/api/v1/monetization/banners', { method: 'GET' });
  }

  /** GET /api/v1/monetization/featured · operationId: monetization_listFeatured · public endpoint (no bearer token required) */
  async monetization_listFeatured(): Promise<unknown> {
    return this.client.request('/api/v1/monetization/featured', { method: 'GET' });
  }

  /** POST /api/v1/monetization/featured · operationId: monetization_createFeatured · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_createFeatured(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/featured', { method: 'POST', body });
  }

  /** POST /api/v1/monetization/featured/quote · operationId: monetization_quoteFeatured · requires bearer JWT (tenant scoping server-side via RLS) */
  async monetization_quoteFeatured(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/monetization/featured/quote', { method: 'POST', body });
  }

  /** GET /api/v1/monetization/promotions · operationId: monetization_listCards · public endpoint (no bearer token required) */
  async monetization_listCards(): Promise<unknown> {
    return this.client.request('/api/v1/monetization/promotions', { method: 'GET' });
  }

  /** POST /api/v1/newsletters/campaigns · operationId: newsletter_createCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_createCampaign(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/campaigns', { method: 'POST', body });
  }

  /** POST /api/v1/newsletters/campaigns/{id}/send · operationId: newsletter_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_sendCampaign(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/campaigns/{id}/send', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/newsletters/preview · operationId: newsletter_preview · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_preview(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/preview', { method: 'POST', body });
  }

  /** GET /api/v1/newsletters/subscribers · operationId: newsletter_subscribers · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_subscribers(): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/subscribers', { method: 'GET' });
  }

  /** GET /api/v1/newsletters/subscription · operationId: newsletter_getSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_getSubscription(): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/subscription', { method: 'GET' });
  }

  /** PUT /api/v1/newsletters/subscription · operationId: newsletter_setSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_setSubscription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/subscription', { method: 'PUT', body });
  }

  /** GET /api/v1/newsletters/templates · operationId: newsletter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_listTemplates(): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/templates', { method: 'GET' });
  }

  /** POST /api/v1/newsletters/templates · operationId: newsletter_saveTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_saveTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/templates', { method: 'POST', body });
  }

  /** PUT /api/v1/newsletters/templates/{name} · operationId: newsletter_saveTemplate_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_saveTemplate_2(name: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/templates/{name}', { method: 'PUT', pathParams: { name }, body });
  }

  /** DELETE /api/v1/newsletters/templates/{name} · operationId: newsletter_deleteTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async newsletter_deleteTemplate(name: string): Promise<unknown> {
    return this.client.request('/api/v1/newsletters/templates/{name}', { method: 'DELETE', pathParams: { name } });
  }

  /** GET /api/v1/ng/admin/certification · operationId: nigerianService_adminCertificationReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminCertificationReport(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/certification', { method: 'GET' });
  }

  /** POST /api/v1/ng/admin/orders/{id}/provider-refund · operationId: nigerianService_adminProviderRefund · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminProviderRefund(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/orders/{id}/provider-refund', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ng/admin/provider-health · operationId: nigerianService_adminProviderHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminProviderHealth(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/provider-health', { method: 'GET' });
  }

  /** POST /api/v1/ng/admin/provider-health/rollup · operationId: nigerianService_adminRunHealthRollup · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminRunHealthRollup(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/provider-health/rollup', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminGetAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetAiraloConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/airalo', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminSaveAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveAiraloConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/airalo', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/airalo/test · operationId: nigerianService_adminTestAiralo · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestAiralo(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/airalo/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminGetGdsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetGdsConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/gds', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminSaveGdsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveGdsConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/gds', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/gds/test · operationId: nigerianService_adminTestGds · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestGds(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/gds/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminGetHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetHerosmsConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/herosms', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminSaveHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveHerosmsConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/herosms', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/herosms/test · operationId: nigerianService_adminTestHerosms · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestHerosms(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/herosms/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminGetReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetReloadlyConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/reloadly', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminSaveReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveReloadlyConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/reloadly', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/reloadly/test · operationId: nigerianService_adminTestReloadly · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestReloadly(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/reloadly/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminGetTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetTruphoneConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/truphone', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminSaveTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveTruphoneConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/truphone', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/truphone/test · operationId: nigerianService_adminTestTruphone · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestTruphone(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/truphone/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminGetTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetTwilioConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/twilio', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminSaveTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveTwilioConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/twilio', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/twilio/test · operationId: nigerianService_adminTestTwilio · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestTwilio(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/twilio/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminGetVonageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetVonageConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vonage', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminSaveVonageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveVonageConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vonage', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/vonage/test · operationId: nigerianService_adminTestVonage · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestVonage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vonage/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminGetVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminGetVtpassConfig(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vtpass', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminSaveVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminSaveVtpassConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vtpass', { method: 'PUT', body });
  }

  /** POST /api/v1/ng/admin/providers/vtpass/test · operationId: nigerianService_adminTestVtpass · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminTestVtpass(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vtpass/test', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/providers/vtpass/variations · operationId: nigerianService_adminVtpassVariations · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminVtpassVariations(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/providers/vtpass/variations', { method: 'GET' });
  }

  /** GET /api/v1/ng/admin/reconciliation · operationId: nigerianService_adminReconciliationDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminReconciliationDashboard(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/reconciliation', { method: 'GET' });
  }

  /** POST /api/v1/ng/admin/reconciliation/run · operationId: nigerianService_adminRunReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminRunReconciliation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/reconciliation/run', { method: 'POST', body });
  }

  /** GET /api/v1/ng/admin/services · operationId: nigerianService_adminListCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminListCatalog(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/services', { method: 'GET' });
  }

  /** PUT /api/v1/ng/admin/services · operationId: nigerianService_adminUpsertCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminUpsertCatalog(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/services', { method: 'PUT', body });
  }

  /** GET /api/v1/ng/admin/usage · operationId: nigerianService_adminUsage · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_adminUsage(): Promise<unknown> {
    return this.client.request('/api/v1/ng/admin/usage', { method: 'GET' });
  }

  /** GET /api/v1/ng/flights/admin/bookings · operationId: flightBooking_adminListBookings · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_adminListBookings(): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/admin/bookings', { method: 'GET' });
  }

  /** GET /api/v1/ng/flights/airlines · operationId: flightBooking_listAirlines · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_listAirlines(): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/airlines', { method: 'GET' });
  }

  /** GET /api/v1/ng/flights/bookings · operationId: flightBooking_listMyBookings · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_listMyBookings(): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/bookings', { method: 'GET' });
  }

  /** POST /api/v1/ng/flights/bookings · operationId: flightBooking_createBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_createBooking(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/bookings', { method: 'POST', body });
  }

  /** GET /api/v1/ng/flights/bookings/{id} · operationId: flightBooking_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_getBooking(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/bookings/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/ng/flights/bookings/{id}/cancel · operationId: flightBooking_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_cancelBooking(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/bookings/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/flights/bookings/{id}/confirm · operationId: flightBooking_confirmBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_confirmBooking(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/bookings/{id}/confirm', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/flights/bookings/{id}/pay · operationId: flightBooking_payBooking · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_payBooking(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/bookings/{id}/pay', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ng/flights/search · operationId: flightBooking_searchFlights · requires bearer JWT (tenant scoping server-side via RLS) */
  async flightBooking_searchFlights(): Promise<unknown> {
    return this.client.request('/api/v1/ng/flights/search', { method: 'GET' });
  }

  /** GET /api/v1/ng/orders · operationId: nigerianService_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_listMyOrders(): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders', { method: 'GET' });
  }

  /** POST /api/v1/ng/orders/{id}/assign-number · operationId: nigerianService_assignNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_assignNumber(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/assign-number', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ng/orders/{id}/esim/instructions · operationId: nigerianService_esimInstructions · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_esimInstructions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/esim/instructions', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/ng/orders/{id}/esim/usage · operationId: nigerianService_esimUsage · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_esimUsage(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/esim/usage', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/ng/orders/{id}/logs · operationId: nigerianService_orderLogs · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_orderLogs(id: string): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/logs', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/ng/orders/{id}/payment/confirm · operationId: nigerianService_confirmGatewayPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_confirmGatewayPayment(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/payment/confirm', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/payment/resume · operationId: nigerianService_resumeGatewayService · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_resumeGatewayService(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/payment/resume', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/poll · operationId: nigerianService_pollStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_pollStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/poll', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/release-number · operationId: nigerianService_releaseNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_releaseNumber(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/release-number', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/renew-number · operationId: nigerianService_renewNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_renewNumber(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/renew-number', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/resume-number · operationId: nigerianService_resumeNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_resumeNumber(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/resume-number', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/suspend-number · operationId: nigerianService_suspendNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_suspendNumber(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/suspend-number', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/top-up · operationId: nigerianService_topUpResource · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_topUpResource(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/top-up', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/ng/orders/{id}/verify-otp · operationId: nigerianService_verifyOtp · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_verifyOtp(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/orders/{id}/verify-otp', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/ng/services · operationId: nigerianService_listCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_listCatalog(): Promise<unknown> {
    return this.client.request('/api/v1/ng/services', { method: 'GET' });
  }

  /** GET /api/v1/ng/services/esim/packages · operationId: nigerianService_listEsimPackages · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_listEsimPackages(): Promise<unknown> {
    return this.client.request('/api/v1/ng/services/esim/packages', { method: 'GET' });
  }

  /** POST /api/v1/ng/services/gateway-checkout · operationId: nigerianService_gatewayCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_gatewayCheckout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/services/gateway-checkout', { method: 'POST', body });
  }

  /** GET /api/v1/ng/services/phone-numbers/search · operationId: nigerianService_searchPhoneNumbers · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_searchPhoneNumbers(): Promise<unknown> {
    return this.client.request('/api/v1/ng/services/phone-numbers/search', { method: 'GET' });
  }

  /** POST /api/v1/ng/services/purchase · operationId: nigerianService_purchase · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_purchase(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/services/purchase', { method: 'POST', body });
  }

  /** POST /api/v1/ng/services/quote · operationId: nigerianService_quote · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_quote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/services/quote', { method: 'POST', body });
  }

  /** POST /api/v1/ng/services/vtpass/verify · operationId: nigerianService_verifyVtpassDestination · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_verifyVtpassDestination(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/services/vtpass/verify', { method: 'POST', body });
  }

  /** POST /api/v1/ng/webhooks/{provider} · operationId: nigerianService_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async nigerianService_providerWebhook(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/ng/webhooks/{provider}', { method: 'POST', pathParams: { provider }, body });
  }

  /** GET /api/v1/notification-center/inbox · operationId: notificationCenter_inbox · requires bearer JWT (tenant scoping server-side via RLS) */
  async notificationCenter_inbox(): Promise<unknown> {
    return this.client.request('/api/v1/notification-center/inbox', { method: 'GET' });
  }

  /** POST /api/v1/notification-center/inbox/{notificationId}/read · operationId: notificationCenter_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
  async notificationCenter_markRead(notificationId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notification-center/inbox/{notificationId}/read', { method: 'POST', pathParams: { notificationId }, body });
  }

  /** GET /api/v1/notification-center/templates · operationId: notificationCenter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
  async notificationCenter_listTemplates(): Promise<unknown> {
    return this.client.request('/api/v1/notification-center/templates', { method: 'GET' });
  }

  /** POST /api/v1/notification-center/templates · operationId: notificationCenter_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async notificationCenter_createTemplate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notification-center/templates', { method: 'POST', body });
  }

  /** GET /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_timeline · requires bearer JWT (tenant scoping server-side via RLS) */
  async notificationCenter_timeline(entityType: string, entityId: string): Promise<unknown> {
    return this.client.request('/api/v1/notification-center/timeline/{entityType}/{entityId}', { method: 'GET', pathParams: { entityType, entityId } });
  }

  /** POST /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_appendTimeline · requires bearer JWT (tenant scoping server-side via RLS) */
  async notificationCenter_appendTimeline(entityType: string, entityId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notification-center/timeline/{entityType}/{entityId}', { method: 'POST', pathParams: { entityType, entityId }, body });
  }

  /** GET /api/v1/notifications · operationId: notification_getMyNotifications · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_getMyNotifications(): Promise<unknown> {
    return this.client.request('/api/v1/notifications', { method: 'GET' });
  }

  /** DELETE /api/v1/notifications/{id} · operationId: notification_deleteNotification · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_deleteNotification(id: string): Promise<unknown> {
    return this.client.request('/api/v1/notifications/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/notifications/{id}/archive · operationId: notification_archive · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_archive(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/{id}/archive', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/notifications/{id}/read · operationId: notification_markRead_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_markRead_2(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/{id}/read', { method: 'POST', pathParams: { id }, body });
  }

  /** PUT /api/v1/notifications/{id}/read · operationId: notification_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_markRead(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/{id}/read', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/notifications/{id}/unarchive · operationId: notification_unarchive · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_unarchive(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/{id}/unarchive', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/notifications/archive-all · operationId: notification_archiveAll · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_archiveAll(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/archive-all', { method: 'POST', body });
  }

  /** GET /api/v1/notifications/history · operationId: notification_history · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_history(): Promise<unknown> {
    return this.client.request('/api/v1/notifications/history', { method: 'GET' });
  }

  /** GET /api/v1/notifications/preferences · operationId: notification_getPreferences · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_getPreferences(): Promise<unknown> {
    return this.client.request('/api/v1/notifications/preferences', { method: 'GET' });
  }

  /** PUT /api/v1/notifications/preferences · operationId: notification_updatePreference · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_updatePreference(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/preferences', { method: 'PUT', body });
  }

  /** GET /api/v1/notifications/push/public-key · operationId: notification_getPushPublicKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_getPushPublicKey(): Promise<unknown> {
    return this.client.request('/api/v1/notifications/push/public-key', { method: 'GET' });
  }

  /** POST /api/v1/notifications/push/subscribe · operationId: notification_registerPushSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_registerPushSubscription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/push/subscribe', { method: 'POST', body });
  }

  /** GET /api/v1/notifications/push/subscriptions · operationId: notification_listPushSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_listPushSubscriptions(): Promise<unknown> {
    return this.client.request('/api/v1/notifications/push/subscriptions', { method: 'GET' });
  }

  /** DELETE /api/v1/notifications/push/subscriptions/{id} · operationId: notification_removePushSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_removePushSubscription(id: string): Promise<unknown> {
    return this.client.request('/api/v1/notifications/push/subscriptions/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/notifications/push/test · operationId: notification_sendTestPush · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_sendTestPush(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/push/test', { method: 'POST', body });
  }

  /** POST /api/v1/notifications/read-all · operationId: notification_markAllRead · requires bearer JWT (tenant scoping server-side via RLS) */
  async notification_markAllRead(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/notifications/read-all', { method: 'POST', body });
  }

  /** GET /api/v1/observability/anomalies · operationId: observability_anomalies · requires bearer JWT (tenant scoping server-side via RLS) */
  async observability_anomalies(): Promise<unknown> {
    return this.client.request('/api/v1/observability/anomalies', { method: 'GET' });
  }

  /** POST /api/v1/observability/health · operationId: observability_health · requires bearer JWT (tenant scoping server-side via RLS) */
  async observability_health(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/observability/health', { method: 'POST', body });
  }

  /** POST /api/v1/observability/logs · operationId: observability_createLog · requires bearer JWT (tenant scoping server-side via RLS) */
  async observability_createLog(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/observability/logs', { method: 'POST', body });
  }

  /** GET /api/v1/observability/metrics · operationId: observability_get_metrics · requires bearer JWT (tenant scoping server-side via RLS) */
  async observability_get_metrics(): Promise<unknown> {
    return this.client.request('/api/v1/observability/metrics', { method: 'GET' });
  }

  /** POST /api/v1/observability/metrics · operationId: observability_createMetric · requires bearer JWT (tenant scoping server-side via RLS) */
  async observability_createMetric(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/observability/metrics', { method: 'POST', body });
  }

  /** GET /api/v1/observability/summary · operationId: observability_summary · requires bearer JWT (tenant scoping server-side via RLS) */
  async observability_summary(): Promise<unknown> {
    return this.client.request('/api/v1/observability/summary', { method: 'GET' });
  }

  /** GET /api/v1/omnichannel/channels · operationId: omnichannel_listChannels · requires bearer JWT (tenant scoping server-side via RLS) */
  async omnichannel_listChannels(): Promise<unknown> {
    return this.client.request('/api/v1/omnichannel/channels', { method: 'GET' });
  }

  /** POST /api/v1/omnichannel/channels · operationId: omnichannel_createChannel · requires bearer JWT (tenant scoping server-side via RLS) */
  async omnichannel_createChannel(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/omnichannel/channels', { method: 'POST', body });
  }

  /** POST /api/v1/omnichannel/channels/{channelId}/inventory-sync · operationId: omnichannel_syncInventory · requires bearer JWT (tenant scoping server-side via RLS) */
  async omnichannel_syncInventory(channelId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/omnichannel/channels/{channelId}/inventory-sync', { method: 'POST', pathParams: { channelId }, body });
  }

  /** GET /api/v1/omnichannel/channels/{channelId}/orders · operationId: omnichannel_channelOrders_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async omnichannel_channelOrders_2(channelId: string): Promise<unknown> {
    return this.client.request('/api/v1/omnichannel/channels/{channelId}/orders', { method: 'GET', pathParams: { channelId } });
  }

  /** GET /api/v1/omnichannel/orders · operationId: omnichannel_channelOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async omnichannel_channelOrders(): Promise<unknown> {
    return this.client.request('/api/v1/omnichannel/orders', { method: 'GET' });
  }

  /** POST /api/v1/operations/certification/issue · operationId: operations_issueCert · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_issueCert(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/certification/issue', { method: 'POST', body });
  }

  /** GET /api/v1/operations/certification/mine · operationId: operations_myCerts · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_myCerts(): Promise<unknown> {
    return this.client.request('/api/v1/operations/certification/mine', { method: 'GET' });
  }

  /** GET /api/v1/operations/certification/programs · operationId: operations_listPrograms · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_listPrograms(): Promise<unknown> {
    return this.client.request('/api/v1/operations/certification/programs', { method: 'GET' });
  }

  /** POST /api/v1/operations/certification/programs · operationId: operations_createProgram · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_createProgram(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/certification/programs', { method: 'POST', body });
  }

  /** GET /api/v1/operations/compliance/checks · operationId: operations_listChecks · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_listChecks(): Promise<unknown> {
    return this.client.request('/api/v1/operations/compliance/checks', { method: 'GET' });
  }

  /** POST /api/v1/operations/compliance/checks · operationId: operations_createCheck · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_createCheck(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/compliance/checks', { method: 'POST', body });
  }

  /** PUT /api/v1/operations/compliance/checks/{id}/resolve · operationId: operations_resolveCheck · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_resolveCheck(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/compliance/checks/{id}/resolve', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/operations/procurement · operationId: operations_listProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_listProcurement(): Promise<unknown> {
    return this.client.request('/api/v1/operations/procurement', { method: 'GET' });
  }

  /** POST /api/v1/operations/procurement · operationId: operations_createProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_createProcurement(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/procurement', { method: 'POST', body });
  }

  /** GET /api/v1/operations/suppliers · operationId: operations_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_listSuppliers(): Promise<unknown> {
    return this.client.request('/api/v1/operations/suppliers', { method: 'GET' });
  }

  /** POST /api/v1/operations/suppliers · operationId: operations_createSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_createSupplier(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/suppliers', { method: 'POST', body });
  }

  /** GET /api/v1/operations/tax/rules · operationId: operations_listTax · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_listTax(): Promise<unknown> {
    return this.client.request('/api/v1/operations/tax/rules', { method: 'GET' });
  }

  /** POST /api/v1/operations/tax/rules · operationId: operations_upsertTax · requires bearer JWT (tenant scoping server-side via RLS) */
  async operations_upsertTax(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/operations/tax/rules', { method: 'POST', body });
  }

  /** GET /api/v1/orders · operationId: order_listOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_listOrders(): Promise<unknown> {
    return this.client.request('/api/v1/orders', { method: 'GET' });
  }

  /** POST /api/v1/orders · operationId: order_createOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_createOrder(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/orders', { method: 'POST', body });
  }

  /** GET /api/v1/orders/{id} · operationId: order_getOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_getOrder(id: string): Promise<unknown> {
    return this.client.request('/api/v1/orders/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/orders/{id}/cancel · operationId: order_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_cancelOrder(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/orders/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/orders/{id}/confirm-delivery · operationId: order_confirmOrderDelivery · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_confirmOrderDelivery(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/orders/{id}/confirm-delivery', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/orders/{id}/receipt · operationId: order_getOrderReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_getOrderReceipt(id: string): Promise<unknown> {
    return this.client.request('/api/v1/orders/{id}/receipt', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/orders/{id}/status · operationId: order_updateOrderStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async order_updateOrderStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/orders/{id}/status', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/organizations/members · operationId: organizationBuilder_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
  async organizationBuilder_addMember(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/organizations/members', { method: 'POST', body });
  }

  /** GET /api/v1/organizations/organizations · operationId: organizationBuilder_listOrgs · requires bearer JWT (tenant scoping server-side via RLS) */
  async organizationBuilder_listOrgs(): Promise<unknown> {
    return this.client.request('/api/v1/organizations/organizations', { method: 'GET' });
  }

  /** POST /api/v1/organizations/organizations · operationId: organizationBuilder_createOrg · requires bearer JWT (tenant scoping server-side via RLS) */
  async organizationBuilder_createOrg(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/organizations/organizations', { method: 'POST', body });
  }

  /** GET /api/v1/organizations/organizations/{orgId}/members · operationId: organizationBuilder_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
  async organizationBuilder_listMembers(orgId: string): Promise<unknown> {
    return this.client.request('/api/v1/organizations/organizations/{orgId}/members', { method: 'GET', pathParams: { orgId } });
  }

  /** POST /api/v1/organizations/units · operationId: organizationBuilder_addUnit · requires bearer JWT (tenant scoping server-side via RLS) */
  async organizationBuilder_addUnit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/organizations/units', { method: 'POST', body });
  }

  /** GET /api/v1/pages · operationId: pageBuilder_listPages · public endpoint (no bearer token required) */
  async pageBuilder_listPages(): Promise<unknown> {
    return this.client.request('/api/v1/pages', { method: 'GET' });
  }

  /** POST /api/v1/pages · operationId: pageBuilder_createPage · requires bearer JWT (tenant scoping server-side via RLS) */
  async pageBuilder_createPage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pages', { method: 'POST', body });
  }

  /** PUT /api/v1/pages/{id}/blocks · operationId: pageBuilder_setBlocks · requires bearer JWT (tenant scoping server-side via RLS) */
  async pageBuilder_setBlocks(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pages/{id}/blocks', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/pages/{id}/publish · operationId: pageBuilder_publishPage · requires bearer JWT (tenant scoping server-side via RLS) */
  async pageBuilder_publishPage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pages/{id}/publish', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/pages/{slug} · operationId: pageBuilder_getPage · public endpoint (no bearer token required) */
  async pageBuilder_getPage(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/pages/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** GET /api/v1/partners/certifications · operationId: partnerEcosystem_listCertifications · requires bearer JWT (tenant scoping server-side via RLS) */
  async partnerEcosystem_listCertifications(): Promise<unknown> {
    return this.client.request('/api/v1/partners/certifications', { method: 'GET' });
  }

  /** POST /api/v1/partners/certifications · operationId: partnerEcosystem_certifyPartner · requires bearer JWT (tenant scoping server-side via RLS) */
  async partnerEcosystem_certifyPartner(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/partners/certifications', { method: 'POST', body });
  }

  /** GET /api/v1/partners/partners · operationId: partnerEcosystem_listPartners · requires bearer JWT (tenant scoping server-side via RLS) */
  async partnerEcosystem_listPartners(): Promise<unknown> {
    return this.client.request('/api/v1/partners/partners', { method: 'GET' });
  }

  /** POST /api/v1/partners/partners · operationId: partnerEcosystem_createPartner · requires bearer JWT (tenant scoping server-side via RLS) */
  async partnerEcosystem_createPartner(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/partners/partners', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listAttempts(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/attempts', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_recordAttempt(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/attempts', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listCurrencies(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/currencies', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_upsertCurrency · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_upsertCurrency(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/currencies', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_listDisputes · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listDisputes(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/disputes', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_createDispute · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_createDispute(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/disputes', { method: 'POST', body });
  }

  /** POST /api/v1/payment-intent-engine/disputes/{id}/resolve · operationId: paymentIntentEngine_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_resolveDispute(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/disputes/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_listGeoRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listGeoRules(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/geo-rules', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_createGeoRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_createGeoRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/geo-rules', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_listHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listHealth(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/health', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_recordHealth · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_recordHealth(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/health', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_listIntents · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listIntents(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/intents', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_createIntent · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_createIntent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/intents', { method: 'POST', body });
  }

  /** POST /api/v1/payment-intent-engine/intents/{id}/confirm · operationId: paymentExecution_confirmIntent · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentExecution_confirmIntent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/intents/{id}/confirm', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/payment-intent-engine/intents/{id}/execute · operationId: paymentExecution_executeIntent · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentExecution_executeIntent(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/intents/{id}/execute', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/payment-intent-engine/intents/{id}/provider · operationId: paymentIntentEngine_selectProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_selectProvider(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/intents/{id}/provider', { method: 'POST', pathParams: { id }, body });
  }

  /** PATCH /api/v1/payment-intent-engine/intents/{id}/status · operationId: paymentIntentEngine_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_updateStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/intents/{id}/status', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listProviders(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/providers', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_upsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_upsertProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/providers', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/providers/execution · operationId: paymentExecution_executionModes · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentExecution_executionModes(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/providers/execution', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/providers/sync · operationId: paymentExecution_syncProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentExecution_syncProviders(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/providers/sync', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_listReconciliations · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listReconciliations(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/reconciliation', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_createReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_createReconciliation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/reconciliation', { method: 'POST', body });
  }

  /** GET /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_listReconCases · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listReconCases(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/reconciliation-cases', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_createReconCase · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_createReconCase(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/reconciliation-cases', { method: 'POST', body });
  }

  /** POST /api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve · operationId: paymentIntentEngine_resolveReconCase · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_resolveReconCase(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_listWebhooks · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_listWebhooks(): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/webhooks', { method: 'GET' });
  }

  /** POST /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_ingestWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_ingestWebhook(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/webhooks', { method: 'POST', body });
  }

  /** POST /api/v1/payment-intent-engine/webhooks/{id}/processed · operationId: paymentIntentEngine_markWebhookProcessed · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentIntentEngine_markWebhookProcessed(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/webhooks/{id}/processed', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentExecution_engineWebhook_2(provider: string): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/webhooks/{provider}', { method: 'GET', pathParams: { provider } });
  }

  /** POST /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async paymentExecution_engineWebhook(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payment-intent-engine/webhooks/{provider}', { method: 'POST', pathParams: { provider }, body });
  }

  /** GET /api/v1/payments/gateways · operationId: payment_listConfiguredGateways · public endpoint (no bearer token required) */
  async payment_listConfiguredGateways(): Promise<unknown> {
    return this.client.request('/api/v1/payments/gateways', { method: 'GET' });
  }

  /** POST /api/v1/payments/initialize · operationId: payment_initializePayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async payment_initializePayment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payments/initialize', { method: 'POST', body });
  }

  /** GET /api/v1/payments/transactions · operationId: payment_myTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async payment_myTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/payments/transactions', { method: 'GET' });
  }

  /** GET /api/v1/payments/verify · operationId: payment_verifyPayment · requires bearer JWT (tenant scoping server-side via RLS) */
  async payment_verifyPayment(): Promise<unknown> {
    return this.client.request('/api/v1/payments/verify', { method: 'GET' });
  }

  /** GET /api/v1/payments/webhook/{gateway} · operationId: payment_webhook_2 · public endpoint (no bearer token required) */
  async payment_webhook_2(gateway: string): Promise<unknown> {
    return this.client.request('/api/v1/payments/webhook/{gateway}', { method: 'GET', pathParams: { gateway } });
  }

  /** POST /api/v1/payments/webhook/{gateway} · operationId: payment_webhook · public endpoint (no bearer token required) */
  async payment_webhook(gateway: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/payments/webhook/{gateway}', { method: 'POST', pathParams: { gateway }, body });
  }

  /** GET /api/v1/pharmacy · operationId: pharmacy_getHealthcareOverview · public endpoint (no bearer token required) */
  async pharmacy_getHealthcareOverview(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/admin/audit/access · operationId: pharmacy_adminAccessLogs · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminAccessLogs(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/audit/access', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/admin/audit/decisions · operationId: pharmacy_adminReviewDecisions · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminReviewDecisions(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/audit/decisions', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/admin/audit/verify · operationId: pharmacy_adminVerifyAuditChain · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminVerifyAuditChain(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/audit/verify', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/admin/credentials/{credentialId}/review · operationId: pharmacy_adminReviewCredential · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminReviewCredential(credentialId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/credentials/{credentialId}/review', { method: 'POST', pathParams: { credentialId }, body });
  }

  /** GET /api/v1/pharmacy/admin/expiring-credentials · operationId: pharmacy_adminExpiringCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminExpiringCredentials(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/expiring-credentials', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/admin/incidents · operationId: pharmacy_adminListIncidents · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminListIncidents(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/incidents', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/admin/incidents/{ref} · operationId: pharmacy_adminGetIncident · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminGetIncident(ref: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/incidents/{ref}', { method: 'GET', pathParams: { ref } });
  }

  /** POST /api/v1/pharmacy/admin/incidents/{ref}/action · operationId: pharmacy_adminActOnIncident · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminActOnIncident(ref: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/incidents/{ref}/action', { method: 'POST', pathParams: { ref }, body });
  }

  /** GET /api/v1/pharmacy/admin/incidents/stats · operationId: pharmacy_adminIncidentStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminIncidentStats(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/incidents/stats', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/admin/medicines · operationId: pharmacy_adminListMedicines · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminListMedicines(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/medicines', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/admin/medicines/{medicineId}/review · operationId: pharmacy_adminReviewMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminReviewMedicine(medicineId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/medicines/{medicineId}/review', { method: 'POST', pathParams: { medicineId }, body });
  }

  /** GET /api/v1/pharmacy/admin/providers · operationId: pharmacy_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminListProviders(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/providers', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/admin/providers/{providerId}/review · operationId: pharmacy_adminReviewProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminReviewProvider(providerId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/providers/{providerId}/review', { method: 'POST', pathParams: { providerId }, body });
  }

  /** GET /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminListRegions · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminListRegions(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/regions', { method: 'GET' });
  }

  /** PUT /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminUpsertRegion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/regions', { method: 'PUT', body });
  }

  /** POST /api/v1/pharmacy/admin/regions/{countryCode}/suspend · operationId: pharmacy_adminSuspendRegion · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminSuspendRegion(countryCode: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/regions/{countryCode}/suspend', { method: 'POST', pathParams: { countryCode }, body });
  }

  /** GET /api/v1/pharmacy/admin/services · operationId: pharmacy_adminListServices · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminListServices(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/services', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/admin/services/{serviceUid}/review · operationId: pharmacy_adminReviewService · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminReviewService(serviceUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/services/{serviceUid}/review', { method: 'POST', pathParams: { serviceUid }, body });
  }

  /** GET /api/v1/pharmacy/admin/stats · operationId: pharmacy_adminHealthcareStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminHealthcareStats(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/stats', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/admin/sweep · operationId: pharmacy_adminRunHealthcareSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_adminRunHealthcareSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/admin/sweep', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/assistant · operationId: pharmacy_healthAssistantCapabilities · public endpoint (no bearer token required) */
  async pharmacy_healthAssistantCapabilities(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/assistant', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/assistant · operationId: pharmacy_askHealthAssistant · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_askHealthAssistant(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/assistant', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/availability · operationId: pharmacy_getHealthcareAvailability · public endpoint (no bearer token required) */
  async pharmacy_getHealthcareAvailability(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/availability', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/benefits · operationId: pharmacy_getBenefits · public endpoint (no bearer token required) */
  async pharmacy_getBenefits(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/benefits', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/benefits/check · operationId: pharmacy_checkBenefits · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_checkBenefits(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/benefits/check', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/consents · operationId: pharmacy_getMyHealthcareConsents · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_getMyHealthcareConsents(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/consents', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/consents · operationId: pharmacy_setMyHealthcareConsent · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_setMyHealthcareConsent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/consents', { method: 'POST', body });
  }

  /** POST /api/v1/pharmacy/documents · operationId: pharmacy_uploadHealthcareDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_uploadHealthcareDocument(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/documents', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/education · operationId: pharmacy_listEducation · public endpoint (no bearer token required) */
  async pharmacy_listEducation(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/education', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/education/{slug} · operationId: pharmacy_getEducationArticle · public endpoint (no bearer token required) */
  async pharmacy_getEducationArticle(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/education/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** POST /api/v1/pharmacy/incidents · operationId: pharmacy_reportIncident · public endpoint (no bearer token required) */
  async pharmacy_reportIncident(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/incidents', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/incidents/mine · operationId: pharmacy_listMyIncidents · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listMyIncidents(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/incidents/mine', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/medicines · operationId: pharmacy_listHealthcareMedicines · public endpoint (no bearer token required) */
  async pharmacy_listHealthcareMedicines(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/medicines', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/medicines/{productId} · operationId: pharmacy_getHealthcareMedicine · public endpoint (no bearer token required) */
  async pharmacy_getHealthcareMedicine(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/medicines/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/pharmacy/orders · operationId: pharmacy_listMyPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listMyPharmacyOrders(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/orders', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/orders/{orderId}/cancel · operationId: pharmacy_cancelPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_cancelPharmacyOrder(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/orders/{orderId}/cancel', { method: 'POST', pathParams: { orderId }, body });
  }

  /** GET /api/v1/pharmacy/orders/{orderId}/manifest · operationId: pharmacy_getPharmacyOrderManifest · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_getPharmacyOrderManifest(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/orders/{orderId}/manifest', { method: 'GET', pathParams: { orderId } });
  }

  /** POST /api/v1/pharmacy/orders/{orderId}/review · operationId: pharmacy_reviewPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_reviewPharmacyOrder(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/orders/{orderId}/review', { method: 'POST', pathParams: { orderId }, body });
  }

  /** GET /api/v1/pharmacy/orders/queue · operationId: pharmacy_listProviderPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listProviderPharmacyOrders(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/orders/queue', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/pharmacy-product-flags · operationId: pharmacy_getMyPrescriptionFlags · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_getMyPrescriptionFlags(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/pharmacy-product-flags', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/prescription-requirements · operationId: pharmacy_getPrescriptionRequirements · public endpoint (no bearer token required) */
  async pharmacy_getPrescriptionRequirements(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescription-requirements', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/prescriptions · operationId: pharmacy_listMyPrescriptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listMyPrescriptions(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/prescriptions · operationId: pharmacy_submitPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_submitPrescription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_getMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_getMyPrescription(ref: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions/{ref}', { method: 'GET', pathParams: { ref } });
  }

  /** DELETE /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_deleteMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_deleteMyPrescription(ref: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions/{ref}', { method: 'DELETE', pathParams: { ref } });
  }

  /** GET /api/v1/pharmacy/prescriptions/{ref}/access-log · operationId: pharmacy_getMyPrescriptionAccess · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_getMyPrescriptionAccess(ref: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions/{ref}/access-log', { method: 'GET', pathParams: { ref } });
  }

  /** POST /api/v1/pharmacy/prescriptions/{ref}/cancel · operationId: pharmacy_cancelMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_cancelMyPrescription(ref: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions/{ref}/cancel', { method: 'POST', pathParams: { ref }, body });
  }

  /** POST /api/v1/pharmacy/prescriptions/{ref}/review · operationId: pharmacy_reviewPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_reviewPrescription(ref: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions/{ref}/review', { method: 'POST', pathParams: { ref }, body });
  }

  /** GET /api/v1/pharmacy/prescriptions/queue · operationId: pharmacy_listPharmacyPrescriptionQueue · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listPharmacyPrescriptionQueue(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/prescriptions/queue', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/provider/apply · operationId: pharmacy_applyAsHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_applyAsHealthcareProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/apply', { method: 'POST', body });
  }

  /** POST /api/v1/pharmacy/provider/credentials · operationId: pharmacy_addHealthcareCredential · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_addHealthcareCredential(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/credentials', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/provider/me · operationId: pharmacy_getMyHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_getMyHealthcareProvider(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/me', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/provider/medicines · operationId: pharmacy_listMyMedicines · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listMyMedicines(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/medicines', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/provider/medicines · operationId: pharmacy_upsertMyMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_upsertMyMedicine(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/medicines', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_listMedicineBatches · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listMedicineBatches(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/medicines/{productId}/batches', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_addMedicineBatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_addMedicineBatch(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/medicines/{productId}/batches', { method: 'POST', pathParams: { productId }, body });
  }

  /** POST /api/v1/pharmacy/provider/medicines/{productId}/submit · operationId: pharmacy_submitMyMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_submitMyMedicine(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/medicines/{productId}/submit', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/pharmacy/provider/services · operationId: pharmacy_listMyHealthcareServices · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listMyHealthcareServices(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/services', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/provider/services · operationId: pharmacy_upsertMyHealthcareService · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_upsertMyHealthcareService(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/services', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/provider/staff · operationId: pharmacy_listHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_listHealthcareStaff(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/staff', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/provider/staff · operationId: pharmacy_addHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_addHealthcareStaff(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/staff', { method: 'POST', body });
  }

  /** POST /api/v1/pharmacy/provider/submit-verification · operationId: pharmacy_submitHealthcareVerification · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_submitHealthcareVerification(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/provider/submit-verification', { method: 'POST', body });
  }

  /** GET /api/v1/pharmacy/providers · operationId: pharmacy_listHealthcareProviders · public endpoint (no bearer token required) */
  async pharmacy_listHealthcareProviders(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/providers', { method: 'GET' });
  }

  /** GET /api/v1/pharmacy/providers/{slug} · operationId: pharmacy_getHealthcareProvider · public endpoint (no bearer token required) */
  async pharmacy_getHealthcareProvider(slug: string): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/providers/{slug}', { method: 'GET', pathParams: { slug } });
  }

  /** GET /api/v1/pharmacy/services · operationId: pharmacy_listHealthcareServices · public endpoint (no bearer token required) */
  async pharmacy_listHealthcareServices(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/services', { method: 'GET' });
  }

  /** POST /api/v1/pharmacy/services/{serviceUid}/book · operationId: pharmacy_bookHealthcareService · requires bearer JWT (tenant scoping server-side via RLS) */
  async pharmacy_bookHealthcareService(serviceUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/services/{serviceUid}/book', { method: 'POST', pathParams: { serviceUid }, body });
  }

  /** GET /api/v1/pharmacy/wellness · operationId: pharmacy_listWellnessProgrammes · public endpoint (no bearer token required) */
  async pharmacy_listWellnessProgrammes(): Promise<unknown> {
    return this.client.request('/api/v1/pharmacy/wellness', { method: 'GET' });
  }

  /** POST /api/v1/policies/approvals · operationId: policyManagement_addApproval · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_addApproval(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/policies/approvals', { method: 'POST', body });
  }

  /** POST /api/v1/policies/compliance-dashboard · operationId: policyManagement_upsertDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_upsertDashboard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/policies/compliance-dashboard', { method: 'POST', body });
  }

  /** GET /api/v1/policies/enforcements · operationId: policyManagement_listEnforcements · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_listEnforcements(): Promise<unknown> {
    return this.client.request('/api/v1/policies/enforcements', { method: 'GET' });
  }

  /** POST /api/v1/policies/enforcements · operationId: policyManagement_recordEnforcement · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_recordEnforcement(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/policies/enforcements', { method: 'POST', body });
  }

  /** POST /api/v1/policies/evidence · operationId: policyManagement_attachEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_attachEvidence(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/policies/evidence', { method: 'POST', body });
  }

  /** GET /api/v1/policies/policies/{policyId}/approvals · operationId: policyManagement_listApprovals · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_listApprovals(policyId: string): Promise<unknown> {
    return this.client.request('/api/v1/policies/policies/{policyId}/approvals', { method: 'GET', pathParams: { policyId } });
  }

  /** GET /api/v1/policies/policies/{policyId}/evidence · operationId: policyManagement_listEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_listEvidence(policyId: string): Promise<unknown> {
    return this.client.request('/api/v1/policies/policies/{policyId}/evidence', { method: 'GET', pathParams: { policyId } });
  }

  /** GET /api/v1/policies/policies/{policyId}/versions · operationId: policyManagement_listVersions · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_listVersions(policyId: string, query?: { "subject"?: string | number | boolean }): Promise<unknown> {
    return this.client.request('/api/v1/policies/policies/{policyId}/versions', { method: 'GET', pathParams: { policyId }, query });
  }

  /** POST /api/v1/policies/versions · operationId: policyManagement_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
  async policyManagement_createVersion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/policies/versions', { method: 'POST', body });
  }

  /** GET /api/v1/pos/availability · operationId: pos_branchAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_branchAvailability(): Promise<unknown> {
    return this.client.request('/api/v1/pos/availability', { method: 'GET' });
  }

  /** POST /api/v1/pos/cash-movements · operationId: pos_cashMovement · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_cashMovement(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/cash-movements', { method: 'POST', body });
  }

  /** POST /api/v1/pos/checkout · operationId: pos_checkout · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_checkout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/checkout', { method: 'POST', body });
  }

  /** GET /api/v1/pos/hardware · operationId: pos_hardwareList · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_hardwareList(): Promise<unknown> {
    return this.client.request('/api/v1/pos/hardware', { method: 'GET' });
  }

  /** GET /api/v1/pos/hardware/{kind}/guidance · operationId: pos_hardwareGuidance · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_hardwareGuidance(kind: string): Promise<unknown> {
    return this.client.request('/api/v1/pos/hardware/{kind}/guidance', { method: 'GET', pathParams: { kind } });
  }

  /** GET /api/v1/pos/hardware/kinds · operationId: pos_get_hardware_kinds · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_get_hardware_kinds(): Promise<unknown> {
    return this.client.request('/api/v1/pos/hardware/kinds', { method: 'GET' });
  }

  /** POST /api/v1/pos/hardware/test · operationId: pos_hardwareTest · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_hardwareTest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/hardware/test', { method: 'POST', body });
  }

  /** POST /api/v1/pos/heartbeat · operationId: pos_post_heartbeat · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_post_heartbeat(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/heartbeat', { method: 'POST', body });
  }

  /** GET /api/v1/pos/lookup · operationId: pos_lookup · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_lookup(): Promise<unknown> {
    return this.client.request('/api/v1/pos/lookup', { method: 'GET' });
  }

  /** GET /api/v1/pos/me · operationId: pos_myCashier · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_myCashier(): Promise<unknown> {
    return this.client.request('/api/v1/pos/me', { method: 'GET' });
  }

  /** GET /api/v1/pos/ping · operationId: pos_ping · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_ping(): Promise<unknown> {
    return this.client.request('/api/v1/pos/ping', { method: 'GET' });
  }

  /** GET /api/v1/pos/receipts · operationId: pos_get_receipts · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_get_receipts(): Promise<unknown> {
    return this.client.request('/api/v1/pos/receipts', { method: 'GET' });
  }

  /** POST /api/v1/pos/returns · operationId: pos_post_returns · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_post_returns(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/returns', { method: 'POST', body });
  }

  /** POST /api/v1/pos/returns/{id}/approve · operationId: pos_post_returns_id_approve · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_post_returns_id_approve(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/returns/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/pos/returns/{id}/inspect · operationId: pos_post_returns_id_inspect · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_post_returns_id_inspect(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/returns/{id}/inspect', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/pos/returns/{id}/refund · operationId: pos_post_returns_id_refund · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_post_returns_id_refund(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/returns/{id}/refund', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/pos/shifts · operationId: pos_myShifts · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_myShifts(): Promise<unknown> {
    return this.client.request('/api/v1/pos/shifts', { method: 'GET' });
  }

  /** POST /api/v1/pos/shifts/close · operationId: pos_closeShift · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_closeShift(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/shifts/close', { method: 'POST', body });
  }

  /** POST /api/v1/pos/shifts/open · operationId: pos_openShift · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_openShift(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/shifts/open', { method: 'POST', body });
  }

  /** POST /api/v1/pos/sync · operationId: pos_syncOffline · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_syncOffline(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/sync', { method: 'POST', body });
  }

  /** GET /api/v1/pos/transactions · operationId: pos_myTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_myTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/pos/transactions', { method: 'GET' });
  }

  /** POST /api/v1/pos/transactions/{id}/cancel · operationId: pos_cancelTransaction · requires bearer JWT (tenant scoping server-side via RLS) */
  async pos_cancelTransaction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/pos/transactions/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/private-security/admin/analytics · operationId: privateSecurity_adminAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminAnalytics(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/analytics', { method: 'GET' });
  }

  /** GET /api/v1/private-security/admin/assignments · operationId: privateSecurity_adminAssignments · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminAssignments(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/assignments', { method: 'GET' });
  }

  /** POST /api/v1/private-security/admin/documents/{documentId}/review · operationId: privateSecurity_adminReviewDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminReviewDocument(documentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/documents/{documentId}/review', { method: 'POST', pathParams: { documentId }, body });
  }

  /** POST /api/v1/private-security/admin/expire-sweep · operationId: privateSecurity_adminExpireSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminExpireSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/expire-sweep', { method: 'POST', body });
  }

  /** GET /api/v1/private-security/admin/policies · operationId: privateSecurity_adminPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminPolicies(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/policies', { method: 'GET' });
  }

  /** PUT /api/v1/private-security/admin/policies · operationId: privateSecurity_adminUpsertPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminUpsertPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/policies', { method: 'PUT', body });
  }

  /** GET /api/v1/private-security/admin/reports · operationId: privateSecurity_adminReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminReports(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/reports', { method: 'GET' });
  }

  /** POST /api/v1/private-security/admin/reports/{reportId}/resolve · operationId: privateSecurity_adminResolveReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminResolveReport(reportId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/reports/{reportId}/resolve', { method: 'POST', pathParams: { reportId }, body });
  }

  /** GET /api/v1/private-security/admin/requests · operationId: privateSecurity_adminRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminRequests(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/requests', { method: 'GET' });
  }

  /** GET /api/v1/private-security/admin/verifications · operationId: privateSecurity_adminVerifications · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminVerifications(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/verifications', { method: 'GET' });
  }

  /** GET /api/v1/private-security/admin/verifications/{vendorId} · operationId: privateSecurity_adminVerification · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminVerification(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/verifications/{vendorId}', { method: 'GET', pathParams: { vendorId } });
  }

  /** POST /api/v1/private-security/admin/verifications/{vendorId}/review · operationId: privateSecurity_adminReviewVerification · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_adminReviewVerification(vendorId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/admin/verifications/{vendorId}/review', { method: 'POST', pathParams: { vendorId }, body });
  }

  /** POST /api/v1/private-security/assignments/{assignmentId}/cancel · operationId: privateSecurity_cancelAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_cancelAssignment(assignmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/{assignmentId}/cancel', { method: 'POST', pathParams: { assignmentId }, body });
  }

  /** POST /api/v1/private-security/assignments/{assignmentId}/claim-completion · operationId: privateSecurity_claimCompletion · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_claimCompletion(assignmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/{assignmentId}/claim-completion', { method: 'POST', pathParams: { assignmentId }, body });
  }

  /** POST /api/v1/private-security/assignments/{assignmentId}/confirm-completion · operationId: privateSecurity_confirmCompletion · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_confirmCompletion(assignmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/{assignmentId}/confirm-completion', { method: 'POST', pathParams: { assignmentId }, body });
  }

  /** POST /api/v1/private-security/assignments/{assignmentId}/dispute · operationId: privateSecurity_disputeAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_disputeAssignment(assignmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/{assignmentId}/dispute', { method: 'POST', pathParams: { assignmentId }, body });
  }

  /** POST /api/v1/private-security/assignments/{assignmentId}/reject-claim · operationId: privateSecurity_rejectClaim · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_rejectClaim(assignmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/{assignmentId}/reject-claim', { method: 'POST', pathParams: { assignmentId }, body });
  }

  /** POST /api/v1/private-security/assignments/{assignmentId}/start · operationId: privateSecurity_startAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_startAssignment(assignmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/{assignmentId}/start', { method: 'POST', pathParams: { assignmentId }, body });
  }

  /** GET /api/v1/private-security/assignments/mine · operationId: privateSecurity_myAssignments · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_myAssignments(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/assignments/mine', { method: 'GET' });
  }

  /** GET /api/v1/private-security/catalog · operationId: privateSecurity_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_catalog(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/catalog', { method: 'GET' });
  }

  /** GET /api/v1/private-security/listings · operationId: privateSecurity_listings · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_listings(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/listings', { method: 'GET' });
  }

  /** PUT /api/v1/private-security/listings/{productId}/detail · operationId: privateSecurity_upsertListingDetail · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_upsertListingDetail(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/listings/{productId}/detail', { method: 'PUT', pathParams: { productId }, body });
  }

  /** GET /api/v1/private-security/providers · operationId: privateSecurity_providers · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_providers(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/providers', { method: 'GET' });
  }

  /** GET /api/v1/private-security/providers/{vendorId} · operationId: privateSecurity_provider · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_provider(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/private-security/providers/{vendorId}', { method: 'GET', pathParams: { vendorId } });
  }

  /** POST /api/v1/private-security/quotes/{quoteId}/accept · operationId: privateSecurity_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_acceptQuote(quoteId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/quotes/{quoteId}/accept', { method: 'POST', pathParams: { quoteId }, body });
  }

  /** POST /api/v1/private-security/quotes/{quoteId}/reject · operationId: privateSecurity_rejectQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_rejectQuote(quoteId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/quotes/{quoteId}/reject', { method: 'POST', pathParams: { quoteId }, body });
  }

  /** POST /api/v1/private-security/quotes/{quoteId}/withdraw · operationId: privateSecurity_withdrawQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_withdrawQuote(quoteId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/quotes/{quoteId}/withdraw', { method: 'POST', pathParams: { quoteId }, body });
  }

  /** POST /api/v1/private-security/reports · operationId: privateSecurity_reportProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_reportProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/reports', { method: 'POST', body });
  }

  /** POST /api/v1/private-security/requests · operationId: privateSecurity_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_createRequest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/requests', { method: 'POST', body });
  }

  /** GET /api/v1/private-security/requests/{requestId} · operationId: privateSecurity_getRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_getRequest(requestId: string): Promise<unknown> {
    return this.client.request('/api/v1/private-security/requests/{requestId}', { method: 'GET', pathParams: { requestId } });
  }

  /** POST /api/v1/private-security/requests/{requestId}/cancel · operationId: privateSecurity_cancelRequest · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_cancelRequest(requestId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/requests/{requestId}/cancel', { method: 'POST', pathParams: { requestId }, body });
  }

  /** POST /api/v1/private-security/requests/{requestId}/quotes · operationId: privateSecurity_submitQuote · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_submitQuote(requestId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/requests/{requestId}/quotes', { method: 'POST', pathParams: { requestId }, body });
  }

  /** GET /api/v1/private-security/requests/mine · operationId: privateSecurity_myRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_myRequests(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/requests/mine', { method: 'GET' });
  }

  /** GET /api/v1/private-security/vendor/open-requests · operationId: privateSecurity_openRequests · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_openRequests(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/vendor/open-requests', { method: 'GET' });
  }

  /** GET /api/v1/private-security/vendor/quotes · operationId: privateSecurity_myQuotes · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_myQuotes(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/vendor/quotes', { method: 'GET' });
  }

  /** POST /api/v1/private-security/verification/apply · operationId: privateSecurity_apply · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_apply(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/verification/apply', { method: 'POST', body });
  }

  /** POST /api/v1/private-security/verification/documents · operationId: privateSecurity_addDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_addDocument(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/private-security/verification/documents', { method: 'POST', body });
  }

  /** DELETE /api/v1/private-security/verification/documents/{documentId} · operationId: privateSecurity_removeDocument · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_removeDocument(documentId: string): Promise<unknown> {
    return this.client.request('/api/v1/private-security/verification/documents/{documentId}', { method: 'DELETE', pathParams: { documentId } });
  }

  /** GET /api/v1/private-security/verification/me · operationId: privateSecurity_myVerification · requires bearer JWT (tenant scoping server-side via RLS) */
  async privateSecurity_myVerification(): Promise<unknown> {
    return this.client.request('/api/v1/private-security/verification/me', { method: 'GET' });
  }

  /** POST /api/v1/procurement/approvals · operationId: procurement_approvePurchase · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_approvePurchase(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/approvals', { method: 'POST', body });
  }

  /** POST /api/v1/procurement/bid-evaluations · operationId: procurement_evaluateBid · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_evaluateBid(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/bid-evaluations', { method: 'POST', body });
  }

  /** GET /api/v1/procurement/bids · operationId: procurement_listBids · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_listBids(): Promise<unknown> {
    return this.client.request('/api/v1/procurement/bids', { method: 'GET' });
  }

  /** POST /api/v1/procurement/bids · operationId: procurement_submitBid · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_submitBid(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/bids', { method: 'POST', body });
  }

  /** GET /api/v1/procurement/contracts · operationId: procurement_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_listContracts(): Promise<unknown> {
    return this.client.request('/api/v1/procurement/contracts', { method: 'GET' });
  }

  /** POST /api/v1/procurement/contracts · operationId: procurement_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_createContract(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/contracts', { method: 'POST', body });
  }

  /** POST /api/v1/procurement/dashboard · operationId: procurement_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_dashboard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/dashboard', { method: 'POST', body });
  }

  /** POST /api/v1/procurement/supplier-performance · operationId: procurement_recordSupplierPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_recordSupplierPerformance(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/supplier-performance', { method: 'POST', body });
  }

  /** GET /api/v1/procurement/suppliers · operationId: procurement_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_listSuppliers(): Promise<unknown> {
    return this.client.request('/api/v1/procurement/suppliers', { method: 'GET' });
  }

  /** POST /api/v1/procurement/suppliers · operationId: procurement_registerSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_registerSupplier(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/suppliers', { method: 'POST', body });
  }

  /** GET /api/v1/procurement/tenders · operationId: procurement_listTenders · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_listTenders(): Promise<unknown> {
    return this.client.request('/api/v1/procurement/tenders', { method: 'GET' });
  }

  /** POST /api/v1/procurement/tenders · operationId: procurement_createTender · requires bearer JWT (tenant scoping server-side via RLS) */
  async procurement_createTender(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/procurement/tenders', { method: 'POST', body });
  }

  /** GET /api/v1/product-types · operationId: productTypeEngine_listTypes · requires bearer JWT (tenant scoping server-side via RLS) */
  async productTypeEngine_listTypes(): Promise<unknown> {
    return this.client.request('/api/v1/product-types', { method: 'GET' });
  }

  /** GET /api/v1/product-types/{type} · operationId: productTypeEngine_typeSchema · requires bearer JWT (tenant scoping server-side via RLS) */
  async productTypeEngine_typeSchema(type: string): Promise<unknown> {
    return this.client.request('/api/v1/product-types/{type}', { method: 'GET', pathParams: { type } });
  }

  /** PATCH /api/v1/product-types/{type}/availability · operationId: productTypeEngine_setAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
  async productTypeEngine_setAvailability(type: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/product-types/{type}/availability', { method: 'PATCH', pathParams: { type }, body });
  }

  /** POST /api/v1/product-types/{type}/products · operationId: productTypeEngine_createTypedProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async productTypeEngine_createTypedProduct(type: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/product-types/{type}/products', { method: 'POST', pathParams: { type }, body });
  }

  /** POST /api/v1/product-types/{type}/validate · operationId: productTypeEngine_validateType · requires bearer JWT (tenant scoping server-side via RLS) */
  async productTypeEngine_validateType(type: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/product-types/{type}/validate', { method: 'POST', pathParams: { type }, body });
  }

  /** GET /api/v1/product-types/products/{productId} · operationId: productTypeEngine_getTypedProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async productTypeEngine_getTypedProduct(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/product-types/products/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/products · operationId: product_listProducts · public endpoint (no bearer token required) */
  async product_listProducts(): Promise<unknown> {
    return this.client.request('/api/v1/products', { method: 'GET' });
  }

  /** POST /api/v1/products · operationId: product_createProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_createProduct(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products', { method: 'POST', body });
  }

  /** GET /api/v1/products/{id} · operationId: product_getProduct · public endpoint (no bearer token required) */
  async product_getProduct(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/products/{id} · operationId: product_updateProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_updateProduct(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** DELETE /api/v1/products/{id} · operationId: product_deleteProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_deleteProduct(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/products/{id}/frequently-bought-with · operationId: productDiscovery_frequentlyPurchasedHandler · public endpoint (no bearer token required) */
  async productDiscovery_frequentlyPurchasedHandler(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/frequently-bought-with', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/products/{id}/offers · operationId: product_getProductOffers · public endpoint (no bearer token required) */
  async product_getProductOffers(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/offers', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/products/{id}/questions · operationId: product_listProductQuestions · public endpoint (no bearer token required) */
  async product_listProductQuestions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/questions', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/products/{id}/questions · operationId: product_askProductQuestion · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_askProductQuestion(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/questions', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/products/{id}/questions/{questionId}/answers · operationId: product_answerProductQuestion · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_answerProductQuestion(id: string, questionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/questions/{questionId}/answers', { method: 'POST', pathParams: { id, questionId }, body });
  }

  /** PUT /api/v1/products/{id}/reaction · operationId: product_setReaction · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_setReaction(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/reaction', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/products/{id}/reactions · operationId: product_getReactions · public endpoint (no bearer token required) */
  async product_getReactions(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/reactions', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/products/{id}/similar · operationId: productDiscovery_similarHandler · public endpoint (no bearer token required) */
  async productDiscovery_similarHandler(id: string): Promise<unknown> {
    return this.client.request('/api/v1/products/{id}/similar', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/products/bulk-csv · operationId: product_bulkUploadCsv · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_bulkUploadCsv(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/bulk-csv', { method: 'POST', body });
  }

  /** GET /api/v1/products/categories · operationId: product_listCategories · public endpoint (no bearer token required) */
  async product_listCategories(): Promise<unknown> {
    return this.client.request('/api/v1/products/categories', { method: 'GET' });
  }

  /** POST /api/v1/products/categories · operationId: product_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_createCategory(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/categories', { method: 'POST', body });
  }

  /** PATCH /api/v1/products/categories/{id} · operationId: product_updateCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_updateCategory(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/categories/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/products/categories/manage · operationId: product_listManagedCategories · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_listManagedCategories(): Promise<unknown> {
    return this.client.request('/api/v1/products/categories/manage', { method: 'GET' });
  }

  /** GET /api/v1/products/compare · operationId: product_compareProducts · public endpoint (no bearer token required) */
  async product_compareProducts(): Promise<unknown> {
    return this.client.request('/api/v1/products/compare', { method: 'GET' });
  }

  /** GET /api/v1/products/compare/saved · operationId: product_getSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_getSavedComparison(): Promise<unknown> {
    return this.client.request('/api/v1/products/compare/saved', { method: 'GET' });
  }

  /** POST /api/v1/products/compare/saved · operationId: product_addSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_addSavedComparison(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/compare/saved', { method: 'POST', body });
  }

  /** DELETE /api/v1/products/compare/saved/{productId} · operationId: product_removeSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_removeSavedComparison(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/products/compare/saved/{productId}', { method: 'DELETE', pathParams: { productId } });
  }

  /** POST /api/v1/products/media-upload · operationId: product_uploadProductMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async product_uploadProductMedia(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/products/media-upload', { method: 'POST', body });
  }

  /** GET /api/v1/products/reactions · operationId: product_listReactions · public endpoint (no bearer token required) */
  async product_listReactions(): Promise<unknown> {
    return this.client.request('/api/v1/products/reactions', { method: 'GET' });
  }

  /** GET /api/v1/professional-services/bookings · operationId: professionalService_bookings · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_bookings(): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/bookings', { method: 'GET' });
  }

  /** POST /api/v1/professional-services/listings · operationId: professionalService_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_createListing(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/listings', { method: 'POST', body });
  }

  /** GET /api/v1/professional-services/listings/{id} · operationId: professionalService_getListing · public endpoint (no bearer token required) */
  async professionalService_getListing(id: string): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/listings/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PATCH /api/v1/professional-services/listings/{id} · operationId: professionalService_updateListing · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_updateListing(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/listings/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/professional-services/listings/{id}/availability · operationId: professionalService_availability · public endpoint (no bearer token required) */
  async professionalService_availability(id: string): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/listings/{id}/availability', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/professional-services/listings/{id}/book · operationId: professionalService_book · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_book(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/listings/{id}/book', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/professional-services/my-listings · operationId: professionalService_myListings · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_myListings(): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/my-listings', { method: 'GET' });
  }

  /** GET /api/v1/professional-services/profile · operationId: professionalService_getMyProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_getMyProfile(): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/profile', { method: 'GET' });
  }

  /** PUT /api/v1/professional-services/profile · operationId: professionalService_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_upsertProfile(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/profile', { method: 'PUT', body });
  }

  /** GET /api/v1/professional-services/profiles/{userId} · operationId: professionalService_getProfile · public endpoint (no bearer token required) */
  async professionalService_getProfile(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/profiles/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** POST /api/v1/professional-services/reindex · operationId: professionalService_reindex · requires bearer JWT (tenant scoping server-side via RLS) */
  async professionalService_reindex(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/professional-services/reindex', { method: 'POST', body });
  }

  /** GET /api/v1/promotions · operationId: promotion_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
  async promotion_listPromotions(): Promise<unknown> {
    return this.client.request('/api/v1/promotions', { method: 'GET' });
  }

  /** POST /api/v1/promotions · operationId: promotion_createPromotion · requires bearer JWT (tenant scoping server-side via RLS) */
  async promotion_createPromotion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/promotions', { method: 'POST', body });
  }

  /** POST /api/v1/promotions/{id}/apply · operationId: promotion_validateAndApply_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async promotion_validateAndApply_2(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/promotions/{id}/apply', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/promotions/{id}/validate · operationId: promotion_validateAndApply · requires bearer JWT (tenant scoping server-side via RLS) */
  async promotion_validateAndApply(id: string): Promise<unknown> {
    return this.client.request('/api/v1/promotions/{id}/validate', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/promotions/mine · operationId: promotion_listMyPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
  async promotion_listMyPromotions(): Promise<unknown> {
    return this.client.request('/api/v1/promotions/mine', { method: 'GET' });
  }

  /** GET /api/v1/public/invoices/{token} · operationId: invoice_viewInvoiceByToken · public endpoint (no bearer token required) */
  async invoice_viewInvoiceByToken(token: string): Promise<unknown> {
    return this.client.request('/api/v1/public/invoices/{token}', { method: 'GET', pathParams: { token } });
  }

  /** GET /api/v1/public/invoices/{token}/pdf · operationId: invoice_downloadInvoicePdfByToken · public endpoint (no bearer token required) */
  async invoice_downloadInvoicePdfByToken(token: string): Promise<unknown> {
    return this.client.request('/api/v1/public/invoices/{token}/pdf', { method: 'GET', pathParams: { token } });
  }

  /** GET /api/v1/realtime/events · operationId: realtime_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
  async realtime_listEvents(): Promise<unknown> {
    return this.client.request('/api/v1/realtime/events', { method: 'GET' });
  }

  /** POST /api/v1/recommendations/assistant · operationId: aiRecommendation_assistant · public endpoint (no bearer token required) */
  async aiRecommendation_assistant(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/recommendations/assistant', { method: 'POST', body });
  }

  /** GET /api/v1/recommendations/for-you/{userId} · operationId: aiRecommendation_forYou · requires bearer JWT (tenant scoping server-side via RLS) */
  async aiRecommendation_forYou(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/recommendations/for-you/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** GET /api/v1/recommendations/frequently-bought/{productId} · operationId: aiRecommendation_frequentlyBought · public endpoint (no bearer token required) */
  async aiRecommendation_frequentlyBought(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/recommendations/frequently-bought/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/recommendations/similar/{productId} · operationId: aiRecommendation_similar · public endpoint (no bearer token required) */
  async aiRecommendation_similar(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/recommendations/similar/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/refunds · operationId: refund_listRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
  async refund_listRefunds(): Promise<unknown> {
    return this.client.request('/api/v1/refunds', { method: 'GET' });
  }

  /** POST /api/v1/refunds · operationId: refund_requestRefund · requires bearer JWT (tenant scoping server-side via RLS) */
  async refund_requestRefund(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/refunds', { method: 'POST', body });
  }

  /** PUT /api/v1/refunds/{id}/approve · operationId: refund_approveRefund · requires bearer JWT (tenant scoping server-side via RLS) */
  async refund_approveRefund(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/refunds/{id}/approve', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/refunds/{id}/reject · operationId: refund_rejectRefund · requires bearer JWT (tenant scoping server-side via RLS) */
  async refund_rejectRefund(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/refunds/{id}/reject', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_listBudgets · requires bearer JWT (tenant scoping server-side via RLS) */
  async reliabilityPlatform_listBudgets(): Promise<unknown> {
    return this.client.request('/api/v1/reliability/error-budgets', { method: 'GET' });
  }

  /** POST /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_upsertBudget · requires bearer JWT (tenant scoping server-side via RLS) */
  async reliabilityPlatform_upsertBudget(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reliability/error-budgets', { method: 'POST', body });
  }

  /** GET /api/v1/reliability/rcas · operationId: reliabilityPlatform_listRcas · requires bearer JWT (tenant scoping server-side via RLS) */
  async reliabilityPlatform_listRcas(): Promise<unknown> {
    return this.client.request('/api/v1/reliability/rcas', { method: 'GET' });
  }

  /** POST /api/v1/reliability/rcas · operationId: reliabilityPlatform_createRca · requires bearer JWT (tenant scoping server-side via RLS) */
  async reliabilityPlatform_createRca(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reliability/rcas', { method: 'POST', body });
  }

  /** GET /api/v1/reserved-standards · operationId: futureReadyStandards_listStandards · requires bearer JWT (tenant scoping server-side via RLS) */
  async futureReadyStandards_listStandards(): Promise<unknown> {
    return this.client.request('/api/v1/reserved-standards', { method: 'GET' });
  }

  /** PATCH /api/v1/reserved-standards/{id}/notes · operationId: futureReadyStandards_updateNotes · requires bearer JWT (tenant scoping server-side via RLS) */
  async futureReadyStandards_updateNotes(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reserved-standards/{id}/notes', { method: 'PATCH', pathParams: { id }, body });
  }

  /** PATCH /api/v1/reserved-standards/{id}/status · operationId: futureReadyStandards_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async futureReadyStandards_updateStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reserved-standards/{id}/status', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/reserved-standards/seed · operationId: futureReadyStandards_seedStandards · requires bearer JWT (tenant scoping server-side via RLS) */
  async futureReadyStandards_seedStandards(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reserved-standards/seed', { method: 'POST', body });
  }

  /** GET /api/v1/retail/branches · operationId: retail_listBranches · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listBranches(): Promise<unknown> {
    return this.client.request('/api/v1/retail/branches', { method: 'GET' });
  }

  /** POST /api/v1/retail/branches · operationId: retail_createBranch · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_createBranch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/branches', { method: 'POST', body });
  }

  /** PUT /api/v1/retail/branches/{id} · operationId: retail_updateBranch · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_updateBranch(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/branches/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/retail/cashiers · operationId: retail_listCashiers · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listCashiers(): Promise<unknown> {
    return this.client.request('/api/v1/retail/cashiers', { method: 'GET' });
  }

  /** POST /api/v1/retail/cashiers · operationId: retail_createCashier · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_createCashier(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/cashiers', { method: 'POST', body });
  }

  /** PATCH /api/v1/retail/cashiers/{id}/status · operationId: retail_setCashierStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_setCashierStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/cashiers/{id}/status', { method: 'PATCH', pathParams: { id }, body });
  }

  /** POST /api/v1/retail/demo/seed · operationId: retail_seedDemo · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_seedDemo(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/demo/seed', { method: 'POST', body });
  }

  /** GET /api/v1/retail/goods-receipts · operationId: retail_listReceipts · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listReceipts(): Promise<unknown> {
    return this.client.request('/api/v1/retail/goods-receipts', { method: 'GET' });
  }

  /** GET /api/v1/retail/inventory · operationId: retail_listInventory · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listInventory(): Promise<unknown> {
    return this.client.request('/api/v1/retail/inventory', { method: 'GET' });
  }

  /** GET /api/v1/retail/inventory/availability · operationId: retail_availability · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_availability(): Promise<unknown> {
    return this.client.request('/api/v1/retail/inventory/availability', { method: 'GET' });
  }

  /** GET /api/v1/retail/inventory/movements · operationId: retail_listMovements · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listMovements(): Promise<unknown> {
    return this.client.request('/api/v1/retail/inventory/movements', { method: 'GET' });
  }

  /** PUT /api/v1/retail/inventory/stock · operationId: retail_setStock · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_setStock(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/inventory/stock', { method: 'PUT', body });
  }

  /** GET /api/v1/retail/pos-session · operationId: retail_myCashier · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_myCashier(): Promise<unknown> {
    return this.client.request('/api/v1/retail/pos-session', { method: 'GET' });
  }

  /** GET /api/v1/retail/purchase-orders · operationId: retail_listPos · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listPos(): Promise<unknown> {
    return this.client.request('/api/v1/retail/purchase-orders', { method: 'GET' });
  }

  /** POST /api/v1/retail/purchase-orders · operationId: retail_createPo · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_createPo(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/purchase-orders', { method: 'POST', body });
  }

  /** POST /api/v1/retail/purchase-orders/{id}/advance · operationId: retail_advancePo · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_advancePo(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/purchase-orders/{id}/advance', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/retail/purchase-orders/{id}/receive · operationId: retail_receivePo · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_receivePo(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/purchase-orders/{id}/receive', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/retail/reports/discrepancies · operationId: retail_discrepancies · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_discrepancies(): Promise<unknown> {
    return this.client.request('/api/v1/retail/reports/discrepancies', { method: 'GET' });
  }

  /** GET /api/v1/retail/reports/products · operationId: retail_productPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_productPerformance(): Promise<unknown> {
    return this.client.request('/api/v1/retail/reports/products', { method: 'GET' });
  }

  /** GET /api/v1/retail/reports/sales · operationId: retail_salesOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_salesOverview(): Promise<unknown> {
    return this.client.request('/api/v1/retail/reports/sales', { method: 'GET' });
  }

  /** GET /api/v1/retail/reports/valuation · operationId: retail_inventoryValuation · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_inventoryValuation(): Promise<unknown> {
    return this.client.request('/api/v1/retail/reports/valuation', { method: 'GET' });
  }

  /** GET /api/v1/retail/returns · operationId: retail_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listReturns(): Promise<unknown> {
    return this.client.request('/api/v1/retail/returns', { method: 'GET' });
  }

  /** GET /api/v1/retail/shifts · operationId: retail_get_shifts · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_get_shifts(): Promise<unknown> {
    return this.client.request('/api/v1/retail/shifts', { method: 'GET' });
  }

  /** GET /api/v1/retail/stores · operationId: retail_listStores · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listStores(): Promise<unknown> {
    return this.client.request('/api/v1/retail/stores', { method: 'GET' });
  }

  /** POST /api/v1/retail/stores · operationId: retail_createStore · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_createStore(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/stores', { method: 'POST', body });
  }

  /** PUT /api/v1/retail/stores/{id} · operationId: retail_updateStore · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_updateStore(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/stores/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/retail/supplier-returns · operationId: retail_supplierReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_supplierReturn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/supplier-returns', { method: 'POST', body });
  }

  /** GET /api/v1/retail/suppliers · operationId: retail_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listSuppliers(): Promise<unknown> {
    return this.client.request('/api/v1/retail/suppliers', { method: 'GET' });
  }

  /** POST /api/v1/retail/suppliers · operationId: retail_createSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_createSupplier(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/suppliers', { method: 'POST', body });
  }

  /** PUT /api/v1/retail/suppliers/{id} · operationId: retail_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_updateSupplier(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/suppliers/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/retail/terminals · operationId: retail_listTerminals · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listTerminals(): Promise<unknown> {
    return this.client.request('/api/v1/retail/terminals', { method: 'GET' });
  }

  /** POST /api/v1/retail/terminals · operationId: retail_registerTerminal · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_registerTerminal(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/terminals', { method: 'POST', body });
  }

  /** PATCH /api/v1/retail/terminals/{id}/status · operationId: retail_setTerminalStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_setTerminalStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/terminals/{id}/status', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/retail/transactions · operationId: retail_listTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/retail/transactions', { method: 'GET' });
  }

  /** GET /api/v1/retail/transfers · operationId: retail_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_listTransfers(): Promise<unknown> {
    return this.client.request('/api/v1/retail/transfers', { method: 'GET' });
  }

  /** POST /api/v1/retail/transfers · operationId: retail_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_createTransfer(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/transfers', { method: 'POST', body });
  }

  /** POST /api/v1/retail/transfers/{id}/advance · operationId: retail_advanceTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async retail_advanceTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/retail/transfers/{id}/advance', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/returns · operationId: returnRequest_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
  async returnRequest_listReturns(): Promise<unknown> {
    return this.client.request('/api/v1/returns', { method: 'GET' });
  }

  /** POST /api/v1/returns · operationId: returnRequest_createReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async returnRequest_createReturn(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/returns', { method: 'POST', body });
  }

  /** POST /api/v1/returns/{id}/inspect · operationId: returnRequest_inspect · requires bearer JWT (tenant scoping server-side via RLS) */
  async returnRequest_inspect(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/returns/{id}/inspect', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/returns/{id}/label · operationId: returnRequest_label · requires bearer JWT (tenant scoping server-side via RLS) */
  async returnRequest_label(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/returns/{id}/label', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/returns/{id}/transition · operationId: returnRequest_transition · requires bearer JWT (tenant scoping server-side via RLS) */
  async returnRequest_transition(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/returns/{id}/transition', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/revenue-guardian/activities · operationId: revenueGuardian_listActivities · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listActivities(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/activities', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/activities · operationId: revenueGuardian_recordActivity · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_recordActivity(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/activities', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/aging · operationId: revenueGuardian_listAging · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listAging(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/aging', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/aging · operationId: revenueGuardian_recordAging · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_recordAging(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/aging', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/cases · operationId: revenueGuardian_listCases · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listCases(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/cases', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/cases · operationId: revenueGuardian_createCase · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_createCase(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/cases', { method: 'POST', body });
  }

  /** PATCH /api/v1/revenue-guardian/cases/{id} · operationId: revenueGuardian_updateCase · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_updateCase(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/cases/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/revenue-guardian/config · operationId: revenueGuardian_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_getConfig(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/config', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/config · operationId: revenueGuardian_upsertConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_upsertConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/config', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/dashboard · operationId: revenueGuardian_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/dashboard', { method: 'GET' });
  }

  /** GET /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_listSummaries · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listSummaries(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/executive-summaries', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_createSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_createSummary(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/executive-summaries', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_listForecasts · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listForecasts(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/forecasts', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_upsertForecast(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/forecasts', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_listLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listLeakage(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/leakage', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_createLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_createLeakage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/leakage', { method: 'POST', body });
  }

  /** POST /api/v1/revenue-guardian/leakage/{id}/resolve · operationId: revenueGuardian_resolveLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_resolveLeakage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/leakage/{id}/resolve', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_listProfiles · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listProfiles(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/profiles', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_upsertProfile(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/profiles', { method: 'POST', body });
  }

  /** POST /api/v1/revenue-guardian/profiles/{customerId}/risk · operationId: revenueGuardian_updateRisk · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_updateRisk(customerId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/profiles/{customerId}/risk', { method: 'POST', pathParams: { customerId }, body });
  }

  /** GET /api/v1/revenue-guardian/promises · operationId: revenueGuardian_listPromises · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listPromises(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/promises', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/promises · operationId: revenueGuardian_createPromise · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_createPromise(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/promises', { method: 'POST', body });
  }

  /** POST /api/v1/revenue-guardian/promises/monitor · operationId: revenueGuardian_monitorPromises · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_monitorPromises(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/promises/monitor', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_listRecommendations · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listRecommendations(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/recommendations', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_createRecommendation · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_createRecommendation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/recommendations', { method: 'POST', body });
  }

  /** GET /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_listWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_listWorkforce(): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/workforce', { method: 'GET' });
  }

  /** POST /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
  async revenueGuardian_registerWorkforce(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/revenue-guardian/workforce', { method: 'POST', body });
  }

  /** POST /api/v1/reviews · operationId: review_createReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_createReview(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reviews', { method: 'POST', body });
  }

  /** PUT /api/v1/reviews/{id} · operationId: review_updateReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_updateReview(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reviews/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** DELETE /api/v1/reviews/{id} · operationId: review_deleteReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_deleteReview(id: string): Promise<unknown> {
    return this.client.request('/api/v1/reviews/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/reviews/{id}/helpful · operationId: review_toggleHelpful · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_toggleHelpful(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reviews/{id}/helpful', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/reviews/{id}/reply · operationId: review_replyToReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_replyToReview(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reviews/{id}/reply', { method: 'POST', pathParams: { id }, body });
  }

  /** PUT /api/v1/reviews/admin/{id}/status · operationId: review_adminSetReviewStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_adminSetReviewStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reviews/admin/{id}/status', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/reviews/admin/all · operationId: review_adminListReviews · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_adminListReviews(): Promise<unknown> {
    return this.client.request('/api/v1/reviews/admin/all', { method: 'GET' });
  }

  /** GET /api/v1/reviews/me · operationId: review_listMyReviews · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_listMyReviews(): Promise<unknown> {
    return this.client.request('/api/v1/reviews/me', { method: 'GET' });
  }

  /** GET /api/v1/reviews/product/{productId} · operationId: review_listProductReviews · public endpoint (no bearer token required) */
  async review_listProductReviews(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/reviews/product/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/reviews/upload-photo · operationId: review_uploadReviewPhoto · requires bearer JWT (tenant scoping server-side via RLS) */
  async review_uploadReviewPhoto(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/reviews/upload-photo', { method: 'POST', body });
  }

  /** GET /api/v1/search · operationId: search_search · public endpoint (no bearer token required) */
  async search_search(): Promise<unknown> {
    return this.client.request('/api/v1/search', { method: 'GET' });
  }

  /** POST /api/v1/search-intelligence/analytics · operationId: searchIntelligence_recordAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async searchIntelligence_recordAnalytics(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search-intelligence/analytics', { method: 'POST', body });
  }

  /** GET /api/v1/search-intelligence/index · operationId: searchIntelligence_listIndexes · requires bearer JWT (tenant scoping server-side via RLS) */
  async searchIntelligence_listIndexes(): Promise<unknown> {
    return this.client.request('/api/v1/search-intelligence/index', { method: 'GET' });
  }

  /** POST /api/v1/search-intelligence/index · operationId: searchIntelligence_createIndex · requires bearer JWT (tenant scoping server-side via RLS) */
  async searchIntelligence_createIndex(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search-intelligence/index', { method: 'POST', body });
  }

  /** POST /api/v1/search-intelligence/saved · operationId: searchIntelligence_saveSearch · requires bearer JWT (tenant scoping server-side via RLS) */
  async searchIntelligence_saveSearch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search-intelligence/saved', { method: 'POST', body });
  }

  /** POST /api/v1/search-intelligence/suggestions · operationId: searchIntelligence_createSuggestion · requires bearer JWT (tenant scoping server-side via RLS) */
  async searchIntelligence_createSuggestion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search-intelligence/suggestions', { method: 'POST', body });
  }

  /** POST /api/v1/search-intelligence/synonyms · operationId: searchIntelligence_createSynonym · requires bearer JWT (tenant scoping server-side via RLS) */
  async searchIntelligence_createSynonym(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search-intelligence/synonyms', { method: 'POST', body });
  }

  /** GET /api/v1/search/autocomplete · operationId: search_autocomplete · public endpoint (no bearer token required) */
  async search_autocomplete(): Promise<unknown> {
    return this.client.request('/api/v1/search/autocomplete', { method: 'GET' });
  }

  /** POST /api/v1/search/barcode · operationId: search_barcodeSearch · public endpoint (no bearer token required) */
  async search_barcodeSearch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/barcode', { method: 'POST', body });
  }

  /** POST /api/v1/search/barcode/decode · operationId: search_barcodeDecode · public endpoint (no bearer token required) */
  async search_barcodeDecode(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/barcode/decode', { method: 'POST', body });
  }

  /** GET /api/v1/search/barcode/validate · operationId: search_barcodeValidate · public endpoint (no bearer token required) */
  async search_barcodeValidate(): Promise<unknown> {
    return this.client.request('/api/v1/search/barcode/validate', { method: 'GET' });
  }

  /** GET /api/v1/search/barcodes · operationId: search_listProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_listProductBarcodes(): Promise<unknown> {
    return this.client.request('/api/v1/search/barcodes', { method: 'GET' });
  }

  /** PUT /api/v1/search/barcodes · operationId: search_setProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_setProductBarcodes(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/barcodes', { method: 'PUT', body });
  }

  /** GET /api/v1/search/barcodes/availability · operationId: search_checkBarcodeAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_checkBarcodeAvailability(): Promise<unknown> {
    return this.client.request('/api/v1/search/barcodes/availability', { method: 'GET' });
  }

  /** GET /api/v1/search/capabilities · operationId: search_capabilities · public endpoint (no bearer token required) */
  async search_capabilities(): Promise<unknown> {
    return this.client.request('/api/v1/search/capabilities', { method: 'GET' });
  }

  /** POST /api/v1/search/click · operationId: search_recordClick · public endpoint (no bearer token required) */
  async search_recordClick(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/click', { method: 'POST', body });
  }

  /** GET /api/v1/search/history · operationId: search_recentSearches · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_recentSearches(): Promise<unknown> {
    return this.client.request('/api/v1/search/history', { method: 'GET' });
  }

  /** DELETE /api/v1/search/history · operationId: search_clearSearchHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_clearSearchHistory(): Promise<unknown> {
    return this.client.request('/api/v1/search/history', { method: 'DELETE' });
  }

  /** POST /api/v1/search/image · operationId: search_imageSearch · public endpoint (no bearer token required) */
  async search_imageSearch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/image', { method: 'POST', body });
  }

  /** POST /api/v1/search/image/index · operationId: search_indexProductImage · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_indexProductImage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/image/index', { method: 'POST', body });
  }

  /** POST /api/v1/search/image/reindex · operationId: search_reindexAllImages · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_reindexAllImages(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/image/reindex', { method: 'POST', body });
  }

  /** GET /api/v1/search/measurement · operationId: search_measurementSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async search_measurementSummary(): Promise<unknown> {
    return this.client.request('/api/v1/search/measurement', { method: 'GET' });
  }

  /** GET /api/v1/search/trending · operationId: search_trending · public endpoint (no bearer token required) */
  async search_trending(): Promise<unknown> {
    return this.client.request('/api/v1/search/trending', { method: 'GET' });
  }

  /** GET /api/v1/search/unified · operationId: search_unifiedSearch · public endpoint (no bearer token required) */
  async search_unifiedSearch(): Promise<unknown> {
    return this.client.request('/api/v1/search/unified', { method: 'GET' });
  }

  /** POST /api/v1/search/voice · operationId: search_voiceSearch · public endpoint (no bearer token required) */
  async search_voiceSearch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/search/voice', { method: 'POST', body });
  }

  /** GET /api/v1/secrets/certificates · operationId: secretsKeyManagement_listCertificates · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_listCertificates(): Promise<unknown> {
    return this.client.request('/api/v1/secrets/certificates', { method: 'GET' });
  }

  /** POST /api/v1/secrets/certificates · operationId: secretsKeyManagement_createCertificate · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_createCertificate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/secrets/certificates', { method: 'POST', body });
  }

  /** GET /api/v1/secrets/keys · operationId: secretsKeyManagement_listKeys · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_listKeys(): Promise<unknown> {
    return this.client.request('/api/v1/secrets/keys', { method: 'GET' });
  }

  /** POST /api/v1/secrets/keys · operationId: secretsKeyManagement_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_createKey(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/secrets/keys', { method: 'POST', body });
  }

  /** GET /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_listRotationPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_listRotationPolicies(): Promise<unknown> {
    return this.client.request('/api/v1/secrets/rotation-policies', { method: 'GET' });
  }

  /** POST /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_createRotationPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_createRotationPolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/secrets/rotation-policies', { method: 'POST', body });
  }

  /** GET /api/v1/secrets/secrets · operationId: secretsKeyManagement_listSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_listSecrets(): Promise<unknown> {
    return this.client.request('/api/v1/secrets/secrets', { method: 'GET' });
  }

  /** POST /api/v1/secrets/secrets · operationId: secretsKeyManagement_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
  async secretsKeyManagement_storeSecret(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/secrets/secrets', { method: 'POST', body });
  }

  /** POST /api/v1/security-comm/actions · operationId: securityComm_moderatorAction · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_moderatorAction(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/actions', { method: 'POST', body });
  }

  /** POST /api/v1/security-comm/attachments · operationId: securityComm_addAttachment · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_addAttachment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/attachments', { method: 'POST', body });
  }

  /** POST /api/v1/security-comm/calls/{id}/recordings · operationId: securityComm_addRecording · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_addRecording(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/calls/{id}/recordings', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/security-comm/calls/video · operationId: securityComm_startVideo · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_startVideo(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/calls/video', { method: 'POST', body });
  }

  /** PUT /api/v1/security-comm/calls/video/{id}/end · operationId: securityComm_endVideo · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_endVideo(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/calls/video/{id}/end', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/security-comm/calls/voice · operationId: securityComm_startVoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_startVoice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/calls/voice', { method: 'POST', body });
  }

  /** PUT /api/v1/security-comm/calls/voice/{id}/end · operationId: securityComm_endVoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_endVoice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/calls/voice/{id}/end', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/security-comm/investigations · operationId: securityComm_createInvestigation · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_createInvestigation(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/investigations', { method: 'POST', body });
  }

  /** GET /api/v1/security-comm/reports · operationId: securityComm_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_listReports(): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/reports', { method: 'GET' });
  }

  /** POST /api/v1/security-comm/reports · operationId: securityComm_report · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_report(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/reports', { method: 'POST', body });
  }

  /** PUT /api/v1/security-comm/reports/{id}/resolve · operationId: securityComm_resolveReport · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_resolveReport(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/reports/{id}/resolve', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/security-comm/scan · operationId: securityComm_scanContent · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityComm_scanContent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-comm/scan', { method: 'POST', body });
  }

  /** GET /api/v1/security-review · operationId: securityReview_getReviewCenter · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_getReviewCenter(): Promise<unknown> {
    return this.client.request('/api/v1/security-review', { method: 'GET' });
  }

  /** GET /api/v1/security-review/audit · operationId: securityReview_listAuditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_listAuditTrail(): Promise<unknown> {
    return this.client.request('/api/v1/security-review/audit', { method: 'GET' });
  }

  /** POST /api/v1/security-review/audit/verify · operationId: securityReview_verifyAuditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_verifyAuditTrail(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/audit/verify', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/destinations/{changeUid}/decision · operationId: securityReview_decideDestination · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_decideDestination(changeUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/destinations/{changeUid}/decision', { method: 'POST', pathParams: { changeUid }, body });
  }

  /** GET /api/v1/security-review/holds · operationId: securityReview_listPaymentHolds · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_listPaymentHolds(): Promise<unknown> {
    return this.client.request('/api/v1/security-review/holds', { method: 'GET' });
  }

  /** POST /api/v1/security-review/holds/{holdUid}/decision · operationId: securityReview_decideHold · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_decideHold(holdUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/holds/{holdUid}/decision', { method: 'POST', pathParams: { holdUid }, body });
  }

  /** POST /api/v1/security-review/pin/challenge · operationId: securityReview_createPinChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_createPinChallenge(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/pin/challenge', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/pin/challenge/{challengeUid}/verify · operationId: securityReview_verifyPinChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_verifyPinChallenge(challengeUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/pin/challenge/{challengeUid}/verify', { method: 'POST', pathParams: { challengeUid }, body });
  }

  /** POST /api/v1/security-review/pin/status · operationId: securityReview_getPinStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_getPinStatus(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/pin/status', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/pin/verify · operationId: securityReview_verifyPin · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_verifyPin(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/pin/verify', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/protection/trigger · operationId: securityReview_triggerProtection · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_triggerProtection(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/protection/trigger', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/staff/role · operationId: securityReview_assignStaffRole · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_assignStaffRole(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/staff/role', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/support/challenges · operationId: securityReview_createChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_createChallenge(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/challenges', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/support/challenges/{challengeUid}/verify · operationId: securityReview_submitChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_submitChallenge(challengeUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/challenges/{challengeUid}/verify', { method: 'POST', pathParams: { challengeUid }, body });
  }

  /** POST /api/v1/security-review/support/locate · operationId: securityReview_locateForSupport · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_locateForSupport(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/locate', { method: 'POST', body });
  }

  /** GET /api/v1/security-review/support/sessions · operationId: securityReview_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_listSessions(): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/sessions', { method: 'GET' });
  }

  /** POST /api/v1/security-review/support/sessions · operationId: securityReview_post_support_sessions · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_post_support_sessions(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/sessions', { method: 'POST', body });
  }

  /** POST /api/v1/security-review/support/sessions/{sessionUid}/end · operationId: securityReview_endSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_endSession(sessionUid: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/sessions/{sessionUid}/end', { method: 'POST', pathParams: { sessionUid }, body });
  }

  /** GET /api/v1/security-review/support/sessions/account/{area} · operationId: securityReview_get_support_sessions_account_area · requires bearer JWT (tenant scoping server-side via RLS) */
  async securityReview_get_support_sessions_account_area(area: string): Promise<unknown> {
    return this.client.request('/api/v1/security-review/support/sessions/account/{area}', { method: 'GET', pathParams: { area } });
  }

  /** POST /api/v1/security/2fa/confirm · operationId: security_confirmTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_confirmTwoFactorSetup(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security/2fa/confirm', { method: 'POST', body });
  }

  /** POST /api/v1/security/2fa/disable · operationId: security_disableTwoFactor · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_disableTwoFactor(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security/2fa/disable', { method: 'POST', body });
  }

  /** POST /api/v1/security/2fa/setup · operationId: security_startTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_startTwoFactorSetup(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/security/2fa/setup', { method: 'POST', body });
  }

  /** GET /api/v1/security/2fa/status · operationId: security_getTwoFactorStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_getTwoFactorStatus(): Promise<unknown> {
    return this.client.request('/api/v1/security/2fa/status', { method: 'GET' });
  }

  /** GET /api/v1/security/admin/ip-overview · operationId: security_adminIpOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_adminIpOverview(): Promise<unknown> {
    return this.client.request('/api/v1/security/admin/ip-overview', { method: 'GET' });
  }

  /** GET /api/v1/security/devices · operationId: security_getDevices · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_getDevices(): Promise<unknown> {
    return this.client.request('/api/v1/security/devices', { method: 'GET' });
  }

  /** DELETE /api/v1/security/devices/{id} · operationId: security_revokeDevice · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_revokeDevice(id: string): Promise<unknown> {
    return this.client.request('/api/v1/security/devices/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/security/login-activity · operationId: security_getLoginActivity · requires bearer JWT (tenant scoping server-side via RLS) */
  async security_getLoginActivity(): Promise<unknown> {
    return this.client.request('/api/v1/security/login-activity', { method: 'GET' });
  }

  /** GET /api/v1/seo-intelligence/audit · operationId: seoIntelligence_audit · requires bearer JWT (tenant scoping server-side via RLS) */
  async seoIntelligence_audit(): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/audit', { method: 'GET' });
  }

  /** GET /api/v1/seo-intelligence/products/{productId} · operationId: seoIntelligence_getProductSeo · public endpoint (no bearer token required) */
  async seoIntelligence_getProductSeo(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/products/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_getSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async seoIntelligence_getSecurityConfig(): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/security-config', { method: 'GET' });
  }

  /** PUT /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_updateSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async seoIntelligence_updateSecurityConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/security-config', { method: 'PUT', body });
  }

  /** GET /api/v1/seo-intelligence/settings · operationId: seoIntelligence_getSeoSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async seoIntelligence_getSeoSettings(): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/settings', { method: 'GET' });
  }

  /** PUT /api/v1/seo-intelligence/settings · operationId: seoIntelligence_updateSeoSetting · requires bearer JWT (tenant scoping server-side via RLS) */
  async seoIntelligence_updateSeoSetting(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/settings', { method: 'PUT', body });
  }

  /** GET /api/v1/seo-intelligence/sitemap · operationId: seoIntelligence_sitemap · public endpoint (no bearer token required) */
  async seoIntelligence_sitemap(): Promise<unknown> {
    return this.client.request('/api/v1/seo-intelligence/sitemap', { method: 'GET' });
  }

  /** POST /api/v1/shipments · operationId: shipment_createShipment · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_createShipment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/shipments', { method: 'POST', body });
  }

  /** GET /api/v1/shipments/{id} · operationId: shipment_getShipment · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_getShipment(id: string): Promise<unknown> {
    return this.client.request('/api/v1/shipments/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/shipments/{id}/assign · operationId: shipment_assignDriver · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_assignDriver(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/shipments/{id}/assign', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/shipments/{id}/proof · operationId: shipment_uploadProof · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_uploadProof(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/shipments/{id}/proof', { method: 'POST', pathParams: { id }, body });
  }

  /** PUT /api/v1/shipments/{id}/status · operationId: shipment_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_updateStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/shipments/{id}/status', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/shipments/driver/jobs · operationId: shipment_deliveryJobs · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_deliveryJobs(): Promise<unknown> {
    return this.client.request('/api/v1/shipments/driver/jobs', { method: 'GET' });
  }

  /** GET /api/v1/shipments/order/{orderId} · operationId: shipment_getByOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_getByOrder(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/shipments/order/{orderId}', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/shipments/track/{trackingNumber} · operationId: shipment_track · public endpoint (no bearer token required) */
  async shipment_track(trackingNumber: string): Promise<unknown> {
    return this.client.request('/api/v1/shipments/track/{trackingNumber}', { method: 'GET', pathParams: { trackingNumber } });
  }

  /** GET /api/v1/shipments/vendor/all · operationId: shipment_vendorShipments · requires bearer JWT (tenant scoping server-side via RLS) */
  async shipment_vendorShipments(): Promise<unknown> {
    return this.client.request('/api/v1/shipments/vendor/all', { method: 'GET' });
  }

  /** POST /api/v1/show-love/gift · operationId: showLove_sendLove · requires bearer JWT (tenant scoping server-side via RLS) */
  async showLove_sendLove(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/show-love/gift', { method: 'POST', body });
  }

  /** POST /api/v1/show-love/products/{productId}/like · operationId: showLove_likeProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async showLove_likeProduct(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/show-love/products/{productId}/like', { method: 'POST', pathParams: { productId }, body });
  }

  /** DELETE /api/v1/show-love/products/{productId}/like · operationId: showLove_unlikeProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async showLove_unlikeProduct(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/show-love/products/{productId}/like', { method: 'DELETE', pathParams: { productId } });
  }

  /** GET /api/v1/show-love/received · operationId: showLove_loveReceived · requires bearer JWT (tenant scoping server-side via RLS) */
  async showLove_loveReceived(): Promise<unknown> {
    return this.client.request('/api/v1/show-love/received', { method: 'GET' });
  }

  /** POST /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_followVendor · requires bearer JWT (tenant scoping server-side via RLS) */
  async showLove_followVendor(vendorId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/show-love/vendors/{vendorId}/follow', { method: 'POST', pathParams: { vendorId }, body });
  }

  /** DELETE /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_unfollowVendor · requires bearer JWT (tenant scoping server-side via RLS) */
  async showLove_unfollowVendor(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/show-love/vendors/{vendorId}/follow', { method: 'DELETE', pathParams: { vendorId } });
  }

  /** POST /api/v1/simulation/runs · operationId: businessSimulation_runScenario · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessSimulation_runScenario(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/simulation/runs', { method: 'POST', body });
  }

  /** GET /api/v1/simulation/scenarios · operationId: businessSimulation_listScenarios · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessSimulation_listScenarios(): Promise<unknown> {
    return this.client.request('/api/v1/simulation/scenarios', { method: 'GET' });
  }

  /** POST /api/v1/simulation/scenarios · operationId: businessSimulation_createScenario · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessSimulation_createScenario(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/simulation/scenarios', { method: 'POST', body });
  }

  /** GET /api/v1/simulation/scenarios/{scenarioId}/runs · operationId: businessSimulation_listRuns · requires bearer JWT (tenant scoping server-side via RLS) */
  async businessSimulation_listRuns(scenarioId: string): Promise<unknown> {
    return this.client.request('/api/v1/simulation/scenarios/{scenarioId}/runs', { method: 'GET', pathParams: { scenarioId } });
  }

  /** GET /api/v1/smm/admin/orders · operationId: smmPanel_adminListOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminListOrders(): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/orders', { method: 'GET' });
  }

  /** GET /api/v1/smm/admin/providers · operationId: smmPanel_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminListProviders(): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/providers', { method: 'GET' });
  }

  /** PUT /api/v1/smm/admin/providers · operationId: smmPanel_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminUpsertProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/providers', { method: 'PUT', body });
  }

  /** DELETE /api/v1/smm/admin/providers/{id} · operationId: smmPanel_adminDeleteProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminDeleteProvider(id: string): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/providers/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** GET /api/v1/smm/admin/providers/{id}/impact · operationId: smmPanel_adminProviderDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminProviderDeletionImpact(id: string): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/providers/{id}/impact', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/smm/admin/providers/{id}/sync-balance · operationId: smmPanel_adminSyncProviderBalance · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminSyncProviderBalance(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/providers/{id}/sync-balance', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/smm/admin/providers/{id}/sync-services · operationId: smmPanel_adminSyncProviderServices · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminSyncProviderServices(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/providers/{id}/sync-services', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/smm/admin/services · operationId: smmPanel_adminListServices · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminListServices(): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/services', { method: 'GET' });
  }

  /** DELETE /api/v1/smm/admin/services · operationId: smmPanel_adminDeleteAllServices · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminDeleteAllServices(): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/services', { method: 'DELETE' });
  }

  /** PATCH /api/v1/smm/admin/services/{id} · operationId: smmPanel_adminUpdateService · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminUpdateService(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/services/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/smm/admin/services/impact · operationId: smmPanel_adminCatalogDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminCatalogDeletionImpact(): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/services/impact', { method: 'GET' });
  }

  /** GET /api/v1/smm/admin/stats · operationId: smmPanel_adminStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminStats(): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/stats', { method: 'GET' });
  }

  /** POST /api/v1/smm/admin/sweep · operationId: smmPanel_adminRunSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminRunSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/sweep', { method: 'POST', body });
  }

  /** POST /api/v1/smm/admin/sweep/avg-time · operationId: smmPanel_adminRunAvgTimeSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminRunAvgTimeSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/sweep/avg-time', { method: 'POST', body });
  }

  /** POST /api/v1/smm/admin/sweep/subscriptions · operationId: smmPanel_adminRunSubscriptionSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminRunSubscriptionSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/sweep/subscriptions', { method: 'POST', body });
  }

  /** GET /api/v1/smm/admin/users/{userId}/prices · operationId: smmPanel_adminListUserPrices · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminListUserPrices(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/users/{userId}/prices', { method: 'GET', pathParams: { userId } });
  }

  /** PUT /api/v1/smm/admin/users/prices · operationId: smmPanel_adminSetUserPrice · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_adminSetUserPrice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/admin/users/prices', { method: 'PUT', body });
  }

  /** GET /api/v1/smm/favorites · operationId: smmPanel_listFavorites · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_listFavorites(): Promise<unknown> {
    return this.client.request('/api/v1/smm/favorites', { method: 'GET' });
  }

  /** POST /api/v1/smm/favorites/{id} · operationId: smmPanel_toggleFavorite · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_toggleFavorite(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/favorites/{id}', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/smm/orders · operationId: smmPanel_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_listMyOrders(): Promise<unknown> {
    return this.client.request('/api/v1/smm/orders', { method: 'GET' });
  }

  /** POST /api/v1/smm/orders · operationId: smmPanel_placeOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_placeOrder(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/orders', { method: 'POST', body });
  }

  /** POST /api/v1/smm/orders/{id}/cancel · operationId: smmPanel_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_cancelOrder(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/orders/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/smm/orders/{id}/refill · operationId: smmPanel_refillOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_refillOrder(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/orders/{id}/refill', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/smm/orders/{id}/sync · operationId: smmPanel_syncMyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_syncMyOrder(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/orders/{id}/sync', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/smm/orders/mass · operationId: smmPanel_massOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_massOrder(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/orders/mass', { method: 'POST', body });
  }

  /** POST /api/v1/smm/reseller/keys · operationId: smmPanel_issueResellerKey · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_issueResellerKey(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/reseller/keys', { method: 'POST', body });
  }

  /** GET /api/v1/smm/services · operationId: smmPanel_listServices · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_listServices(): Promise<unknown> {
    return this.client.request('/api/v1/smm/services', { method: 'GET' });
  }

  /** POST /api/v1/smm/services/quote · operationId: smmPanel_quote · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_quote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/services/quote', { method: 'POST', body });
  }

  /** GET /api/v1/smm/subscriptions · operationId: smmPanel_listSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_listSubscriptions(): Promise<unknown> {
    return this.client.request('/api/v1/smm/subscriptions', { method: 'GET' });
  }

  /** POST /api/v1/smm/subscriptions · operationId: smmPanel_createSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_createSubscription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/subscriptions', { method: 'POST', body });
  }

  /** PATCH /api/v1/smm/subscriptions/{id} · operationId: smmPanel_updateSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async smmPanel_updateSubscription(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/smm/subscriptions/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** GET /api/v1/sms-api/account · operationId: sms_account_2 · public endpoint (no bearer token required) */
  async sms_account_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/account', { method: 'GET' });
  }

  /** POST /api/v1/sms-api/account · operationId: sms_requestAccount_2 · public endpoint (no bearer token required) */
  async sms_requestAccount_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/account', { method: 'POST', body });
  }

  /** GET /api/v1/sms-api/balance · operationId: sms_balance_2 · public endpoint (no bearer token required) */
  async sms_balance_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/balance', { method: 'GET' });
  }

  /** GET /api/v1/sms-api/campaigns · operationId: sms_campaigns_2 · public endpoint (no bearer token required) */
  async sms_campaigns_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/campaigns', { method: 'GET' });
  }

  /** GET /api/v1/sms-api/campaigns/{id} · operationId: sms_campaign_2 · public endpoint (no bearer token required) */
  async sms_campaign_2(id: string): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/campaigns/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/sms-api/campaigns/{id}/cancel · operationId: sms_cancel_2 · public endpoint (no bearer token required) */
  async sms_cancel_2(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/campaigns/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/sms-api/campaigns/lookup · operationId: sms_lookupCampaign_2 · public endpoint (no bearer token required) */
  async sms_lookupCampaign_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/campaigns/lookup', { method: 'GET' });
  }

  /** GET /api/v1/sms-api/contacts · operationId: sms_contacts_2 · public endpoint (no bearer token required) */
  async sms_contacts_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/contacts', { method: 'GET' });
  }

  /** POST /api/v1/sms-api/contacts · operationId: sms_saveContacts_2 · public endpoint (no bearer token required) */
  async sms_saveContacts_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/contacts', { method: 'POST', body });
  }

  /** POST /api/v1/sms-api/contacts/opt-out · operationId: sms_optOut_2 · public endpoint (no bearer token required) */
  async sms_optOut_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/contacts/opt-out', { method: 'POST', body });
  }

  /** POST /api/v1/sms-api/messages · operationId: sms_submit_2 · public endpoint (no bearer token required) */
  async sms_submit_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/messages', { method: 'POST', body });
  }

  /** GET /api/v1/sms-api/messages/{id} · operationId: sms_message_2 · public endpoint (no bearer token required) */
  async sms_message_2(id: string): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/messages/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/sms-api/quote · operationId: sms_quote_2 · public endpoint (no bearer token required) */
  async sms_quote_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/quote', { method: 'POST', body });
  }

  /** POST /api/v1/sms-api/sandbox/validate · operationId: sms_sandboxValidate · public endpoint (no bearer token required) */
  async sms_sandboxValidate(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/sandbox/validate', { method: 'POST', body });
  }

  /** GET /api/v1/sms-api/sender-ids · operationId: sms_senders_2 · public endpoint (no bearer token required) */
  async sms_senders_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/sender-ids', { method: 'GET' });
  }

  /** POST /api/v1/sms-api/sender-ids · operationId: sms_requestSender_2 · public endpoint (no bearer token required) */
  async sms_requestSender_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/sender-ids', { method: 'POST', body });
  }

  /** GET /api/v1/sms-api/transactions · operationId: sms_transactions_2 · public endpoint (no bearer token required) */
  async sms_transactions_2(): Promise<unknown> {
    return this.client.request('/api/v1/sms-api/transactions', { method: 'GET' });
  }

  /** GET /api/v1/sms/account · operationId: sms_account · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_account(): Promise<unknown> {
    return this.client.request('/api/v1/sms/account', { method: 'GET' });
  }

  /** POST /api/v1/sms/account · operationId: sms_requestAccount · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_requestAccount(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/account', { method: 'POST', body });
  }

  /** GET /api/v1/sms/admin/accounts · operationId: sms_accountReviews · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_accountReviews(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/accounts', { method: 'GET' });
  }

  /** POST /api/v1/sms/admin/accounts/{id}/review · operationId: sms_reviewAccount · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_reviewAccount(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/accounts/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/sms/admin/finance-estimate · operationId: sms_financeEstimate · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_financeEstimate(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/finance-estimate', { method: 'GET' });
  }

  /** GET /api/v1/sms/admin/issues · operationId: sms_issues · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_issues(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/issues', { method: 'GET' });
  }

  /** POST /api/v1/sms/admin/messages/{id}/refund · operationId: sms_refund · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_refund(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/messages/{id}/refund', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/sms/admin/operations · operationId: sms_operations · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_operations(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/operations', { method: 'GET' });
  }

  /** GET /api/v1/sms/admin/prices · operationId: sms_prices · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_prices(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/prices', { method: 'GET' });
  }

  /** POST /api/v1/sms/admin/prices · operationId: sms_createPrice · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_createPrice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/prices', { method: 'POST', body });
  }

  /** POST /api/v1/sms/admin/prices/{id}/deactivate · operationId: sms_deactivatePrice · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_deactivatePrice(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/prices/{id}/deactivate', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/sms/admin/provider · operationId: sms_providerConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_providerConfig(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/provider', { method: 'GET' });
  }

  /** PUT /api/v1/sms/admin/provider · operationId: sms_saveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_saveProvider(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/provider', { method: 'PUT', body });
  }

  /** GET /api/v1/sms/admin/sender-ids · operationId: sms_approvals · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_approvals(): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/sender-ids', { method: 'GET' });
  }

  /** POST /api/v1/sms/admin/sender-ids/{id}/review · operationId: sms_reviewSender · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_reviewSender(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/admin/sender-ids/{id}/review', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/sms/balance · operationId: sms_balance · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_balance(): Promise<unknown> {
    return this.client.request('/api/v1/sms/balance', { method: 'GET' });
  }

  /** GET /api/v1/sms/campaigns · operationId: sms_campaigns · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_campaigns(): Promise<unknown> {
    return this.client.request('/api/v1/sms/campaigns', { method: 'GET' });
  }

  /** POST /api/v1/sms/campaigns · operationId: sms_submit · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_submit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/campaigns', { method: 'POST', body });
  }

  /** GET /api/v1/sms/campaigns/{id} · operationId: sms_campaign · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_campaign(id: string): Promise<unknown> {
    return this.client.request('/api/v1/sms/campaigns/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/sms/campaigns/{id}/cancel · operationId: sms_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_cancel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/campaigns/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/sms/campaigns/lookup · operationId: sms_lookupCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_lookupCampaign(): Promise<unknown> {
    return this.client.request('/api/v1/sms/campaigns/lookup', { method: 'GET' });
  }

  /** GET /api/v1/sms/contacts · operationId: sms_contacts · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_contacts(): Promise<unknown> {
    return this.client.request('/api/v1/sms/contacts', { method: 'GET' });
  }

  /** POST /api/v1/sms/contacts · operationId: sms_saveContacts · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_saveContacts(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/contacts', { method: 'POST', body });
  }

  /** POST /api/v1/sms/contacts/opt-out · operationId: sms_optOut · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_optOut(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/contacts/opt-out', { method: 'POST', body });
  }

  /** GET /api/v1/sms/messages/{id} · operationId: sms_message · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_message(id: string): Promise<unknown> {
    return this.client.request('/api/v1/sms/messages/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/sms/quote · operationId: sms_quote · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_quote(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/quote', { method: 'POST', body });
  }

  /** GET /api/v1/sms/sender-ids · operationId: sms_senders · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_senders(): Promise<unknown> {
    return this.client.request('/api/v1/sms/sender-ids', { method: 'GET' });
  }

  /** POST /api/v1/sms/sender-ids · operationId: sms_requestSender · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_requestSender(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/sms/sender-ids', { method: 'POST', body });
  }

  /** GET /api/v1/sms/transactions · operationId: sms_transactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async sms_transactions(): Promise<unknown> {
    return this.client.request('/api/v1/sms/transactions', { method: 'GET' });
  }

  /** GET /api/v1/store/settings · operationId: store_getStoreSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async store_getStoreSettings(): Promise<unknown> {
    return this.client.request('/api/v1/store/settings', { method: 'GET' });
  }

  /** PUT /api/v1/store/settings · operationId: store_updateStoreSettings · requires bearer JWT (tenant scoping server-side via RLS) */
  async store_updateStoreSettings(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/store/settings', { method: 'PUT', body });
  }

  /** GET /api/v1/store/settings/{category} · operationId: store_getStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async store_getStoreSettingsCategory(category: string): Promise<unknown> {
    return this.client.request('/api/v1/store/settings/{category}', { method: 'GET', pathParams: { category } });
  }

  /** PUT /api/v1/store/settings/{category} · operationId: store_updateStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS) */
  async store_updateStoreSettingsCategory(category: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/store/settings/{category}', { method: 'PUT', pathParams: { category }, body });
  }

  /** DELETE /api/v1/storefront/browsing-history · operationId: storefront_clearBrowsingHistory · requires bearer JWT (tenant scoping server-side via RLS) */
  async storefront_clearBrowsingHistory(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/browsing-history', { method: 'DELETE' });
  }

  /** GET /api/v1/storefront/feed · operationId: storefront_getStorefrontFeed · public endpoint (no bearer token required) */
  async storefront_getStorefrontFeed(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/feed', { method: 'GET' });
  }

  /** GET /api/v1/storefront/homepage · operationId: storefront_getActiveHomepage · public endpoint (no bearer token required) */
  async storefront_getActiveHomepage(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/homepage', { method: 'GET' });
  }

  /** GET /api/v1/storefront/homepages · operationId: storefront_listHomepages · public endpoint (no bearer token required) */
  async storefront_listHomepages(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/homepages', { method: 'GET' });
  }

  /** PUT /api/v1/storefront/homepages/{id}/activate · operationId: storefront_activateHomepage · requires bearer JWT (tenant scoping server-side via RLS) */
  async storefront_activateHomepage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/storefront/homepages/{id}/activate', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/storefront/homepages/{id}/config · operationId: storefront_updateHomepageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async storefront_updateHomepageConfig(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/storefront/homepages/{id}/config', { method: 'PUT', pathParams: { id }, body });
  }

  /** GET /api/v1/storefront/products/{id}/also-viewed · operationId: storefront_getAlsoViewed · public endpoint (no bearer token required) */
  async storefront_getAlsoViewed(id: string): Promise<unknown> {
    return this.client.request('/api/v1/storefront/products/{id}/also-viewed', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/storefront/products/{id}/frequently-bought · operationId: storefront_getFrequentlyBought · public endpoint (no bearer token required) */
  async storefront_getFrequentlyBought(id: string): Promise<unknown> {
    return this.client.request('/api/v1/storefront/products/{id}/frequently-bought', { method: 'GET', pathParams: { id } });
  }

  /** GET /api/v1/storefront/products/{id}/recommendations · operationId: storefront_getRecommendations · public endpoint (no bearer token required) */
  async storefront_getRecommendations(id: string): Promise<unknown> {
    return this.client.request('/api/v1/storefront/products/{id}/recommendations', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/storefront/products/{id}/view · operationId: storefront_recordView · public endpoint (no bearer token required) */
  async storefront_recordView(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/storefront/products/{id}/view', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/storefront/recently-viewed · operationId: storefront_getRecentlyViewed · requires bearer JWT (tenant scoping server-side via RLS) */
  async storefront_getRecentlyViewed(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/recently-viewed', { method: 'GET' });
  }

  /** POST /api/v1/storefront/recommendations/browsing-history · operationId: storefront_getBrowsingHistoryRail · public endpoint (no bearer token required) */
  async storefront_getBrowsingHistoryRail(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/storefront/recommendations/browsing-history', { method: 'POST', body });
  }

  /** POST /api/v1/storefront/recommendations/feedback · operationId: storefront_recordFeedback · requires bearer JWT (tenant scoping server-side via RLS) */
  async storefront_recordFeedback(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/storefront/recommendations/feedback', { method: 'POST', body });
  }

  /** GET /api/v1/storefront/recommendations/personalized · operationId: storefront_getPersonalized · requires bearer JWT (tenant scoping server-side via RLS) */
  async storefront_getPersonalized(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/recommendations/personalized', { method: 'GET' });
  }

  /** GET /api/v1/storefront/top-selling · operationId: storefront_getTopSellingProducts · public endpoint (no bearer token required) */
  async storefront_getTopSellingProducts(): Promise<unknown> {
    return this.client.request('/api/v1/storefront/top-selling', { method: 'GET' });
  }

  /** POST /api/v1/stream-products/{productId}/playback · operationId: stream_track · requires bearer JWT (tenant scoping server-side via RLS) */
  async stream_track(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/stream-products/{productId}/playback', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/stream-products/{productId}/playback/summary · operationId: stream_summary · requires bearer JWT (tenant scoping server-side via RLS) */
  async stream_summary(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/stream-products/{productId}/playback/summary', { method: 'GET', pathParams: { productId } });
  }

  /** GET /api/v1/stream-products/{productId}/sessions · operationId: stream_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
  async stream_listSessions(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/stream-products/{productId}/sessions', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/stream-products/{productId}/sessions · operationId: stream_createSession · requires bearer JWT (tenant scoping server-side via RLS) */
  async stream_createSession(productId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/stream-products/{productId}/sessions', { method: 'POST', pathParams: { productId }, body });
  }

  /** GET /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_get_boxes · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscriptionCommerce_get_boxes(): Promise<unknown> {
    return this.client.request('/api/v1/subscription-commerce/boxes', { method: 'GET' });
  }

  /** POST /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_post_boxes · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscriptionCommerce_post_boxes(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscription-commerce/boxes', { method: 'POST', body });
  }

  /** POST /api/v1/subscription-commerce/usage · operationId: subscriptionCommerce_post_usage · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscriptionCommerce_post_usage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscription-commerce/usage', { method: 'POST', body });
  }

  /** GET /api/v1/subscription-commerce/usage/{subscriptionId} · operationId: subscriptionCommerce_get_usage_subscriptionId · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscriptionCommerce_get_usage_subscriptionId(subscriptionId: string): Promise<unknown> {
    return this.client.request('/api/v1/subscription-commerce/usage/{subscriptionId}', { method: 'GET', pathParams: { subscriptionId } });
  }

  /** GET /api/v1/subscriptions/admin/all · operationId: subscription_adminListSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_adminListSubscriptions(): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/admin/all', { method: 'GET' });
  }

  /** GET /api/v1/subscriptions/admin/plans · operationId: subscription_adminListPlans · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_adminListPlans(): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/admin/plans', { method: 'GET' });
  }

  /** GET /api/v1/subscriptions/admin/stats · operationId: subscription_adminSubscriptionStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_adminSubscriptionStats(): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/admin/stats', { method: 'GET' });
  }

  /** POST /api/v1/subscriptions/cancel · operationId: subscription_cancelSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_cancelSubscription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/cancel', { method: 'POST', body });
  }

  /** POST /api/v1/subscriptions/change-plan · operationId: subscription_upgradeDowngrade · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_upgradeDowngrade(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/change-plan', { method: 'POST', body });
  }

  /** GET /api/v1/subscriptions/me · operationId: subscription_getMySubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_getMySubscription(): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/me', { method: 'GET' });
  }

  /** GET /api/v1/subscriptions/me/invoices · operationId: subscription_myInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_myInvoices(): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/me/invoices', { method: 'GET' });
  }

  /** POST /api/v1/subscriptions/pause · operationId: subscription_pauseSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_pauseSubscription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/pause', { method: 'POST', body });
  }

  /** GET /api/v1/subscriptions/plans · operationId: subscription_listPlans · public endpoint (no bearer token required) */
  async subscription_listPlans(): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/plans', { method: 'GET' });
  }

  /** POST /api/v1/subscriptions/plans · operationId: subscription_createPlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_createPlan(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/plans', { method: 'POST', body });
  }

  /** PUT /api/v1/subscriptions/plans/{id} · operationId: subscription_updatePlan · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_updatePlan(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/plans/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/subscriptions/resume · operationId: subscription_resumeSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_resumeSubscription(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/resume', { method: 'POST', body });
  }

  /** POST /api/v1/subscriptions/subscribe · operationId: subscription_subscribe · requires bearer JWT (tenant scoping server-side via RLS) */
  async subscription_subscribe(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/subscriptions/subscribe', { method: 'POST', body });
  }

  /** GET /api/v1/super-admin/configuration · operationId: superAdminConfiguration_configurationOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_configurationOverview(): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration', { method: 'GET' });
  }

  /** GET /api/v1/super-admin/configuration/auth-providers · operationId: superAdminConfiguration_providerOverview · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_providerOverview(): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/auth-providers', { method: 'GET' });
  }

  /** PATCH /api/v1/super-admin/configuration/auth-providers/{provider} · operationId: superAdminConfiguration_saveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_saveProvider(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/auth-providers/{provider}', { method: 'PATCH', pathParams: { provider }, body });
  }

  /** PATCH /api/v1/super-admin/configuration/auth-providers/{provider}/state · operationId: superAdminConfiguration_setProviderState · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_setProviderState(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/auth-providers/{provider}/state', { method: 'PATCH', pathParams: { provider }, body });
  }

  /** POST /api/v1/super-admin/configuration/auth-providers/{provider}/validate · operationId: superAdminConfiguration_validateProvider · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_validateProvider(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/auth-providers/{provider}/validate', { method: 'POST', pathParams: { provider }, body });
  }

  /** PATCH /api/v1/super-admin/configuration/integrations/{id} · operationId: superAdminConfiguration_updateIntegrationConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_updateIntegrationConfig(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/integrations/{id}', { method: 'PATCH', pathParams: { id }, body });
  }

  /** PUT /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_storeSecret(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/secrets/{key}', { method: 'PUT', pathParams: { key }, body });
  }

  /** PATCH /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_updateSecretState · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_updateSecretState(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/secrets/{key}', { method: 'PATCH', pathParams: { key }, body });
  }

  /** DELETE /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_retireSecret · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_retireSecret(key: string): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/secrets/{key}', { method: 'DELETE', pathParams: { key } });
  }

  /** PUT /api/v1/super-admin/configuration/settings/{key} · operationId: superAdminConfiguration_updatePlatformSetting · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_updatePlatformSetting(key: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/configuration/settings/{key}', { method: 'PUT', pathParams: { key }, body });
  }

  /** GET /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_getPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/payout-policy', { method: 'GET' });
  }

  /** PUT /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_updatePolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/payout-policy', { method: 'PUT', body });
  }

  /** POST /api/v1/super-admin/payout-policy/sweep · operationId: superAdminConfiguration_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_runSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/payout-policy/sweep', { method: 'POST', body });
  }

  /** GET /api/v1/super-admin/tripgic · operationId: superAdminConfiguration_overview · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_overview(): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic', { method: 'GET' });
  }

  /** PUT /api/v1/super-admin/tripgic/credentials/{environment} · operationId: superAdminConfiguration_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_saveCredentials(environment: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/credentials/{environment}', { method: 'PUT', pathParams: { environment }, body });
  }

  /** PATCH /api/v1/super-admin/tripgic/environment · operationId: superAdminConfiguration_selectEnvironment · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_selectEnvironment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/environment', { method: 'PATCH', body });
  }

  /** GET /api/v1/super-admin/tripgic/logs · operationId: superAdminConfiguration_logs · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_logs(): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/logs', { method: 'GET' });
  }

  /** POST /api/v1/super-admin/tripgic/logs/{logId}/retry · operationId: superAdminConfiguration_retry · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_retry(logId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/logs/{logId}/retry', { method: 'POST', pathParams: { logId }, body });
  }

  /** GET /api/v1/super-admin/tripgic/monitoring · operationId: superAdminConfiguration_monitoring · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_monitoring(): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/monitoring', { method: 'GET' });
  }

  /** PATCH /api/v1/super-admin/tripgic/services/{service} · operationId: superAdminConfiguration_changeService · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_changeService(service: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/services/{service}', { method: 'PATCH', pathParams: { service }, body });
  }

  /** POST /api/v1/super-admin/tripgic/services/{service}/test · operationId: superAdminConfiguration_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
  async superAdminConfiguration_testConnection(service: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/super-admin/tripgic/services/{service}/test', { method: 'POST', pathParams: { service }, body });
  }

  /** GET /api/v1/suppliers/me · operationId: supplier_get_me · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_get_me(): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me', { method: 'GET' });
  }

  /** PUT /api/v1/suppliers/me · operationId: supplier_put_me · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_put_me(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me', { method: 'PUT', body });
  }

  /** POST /api/v1/suppliers/me/documents · operationId: supplier_post_me_documents · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_post_me_documents(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me/documents', { method: 'POST', body });
  }

  /** GET /api/v1/suppliers/me/documents/{documentId}/download · operationId: supplier_get_me_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_get_me_documents_documentId_download(documentId: string): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me/documents/{documentId}/download', { method: 'GET', pathParams: { documentId } });
  }

  /** GET /api/v1/suppliers/me/listings · operationId: supplier_get_me_listings · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_get_me_listings(): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me/listings', { method: 'GET' });
  }

  /** PUT /api/v1/suppliers/me/listings/{id} · operationId: supplier_put_me_listings_id · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_put_me_listings_id(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me/listings/{id}', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/suppliers/me/submit · operationId: supplier_post_me_submit · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplier_post_me_submit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/suppliers/me/submit', { method: 'POST', body });
  }

  /** POST /api/v1/supply-chain/forecasts · operationId: supplyChain_forecast · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplyChain_forecast(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/supply-chain/forecasts', { method: 'POST', body });
  }

  /** POST /api/v1/supply-chain/optimization · operationId: supplyChain_optimization · requires bearer JWT (tenant scoping server-side via RLS) */
  async supplyChain_optimization(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/supply-chain/optimization', { method: 'POST', body });
  }

  /** POST /api/v1/tax/invoices · operationId: taxIntelligence_createInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
  async taxIntelligence_createInvoice(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/tax/invoices', { method: 'POST', body });
  }

  /** GET /api/v1/tax/rules · operationId: taxIntelligence_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async taxIntelligence_listRules(): Promise<unknown> {
    return this.client.request('/api/v1/tax/rules', { method: 'GET' });
  }

  /** POST /api/v1/tax/rules · operationId: taxIntelligence_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async taxIntelligence_createRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/tax/rules', { method: 'POST', body });
  }

  /** POST /api/v1/telegram/account/link · operationId: telegram_completeAccountLink_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_completeAccountLink_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/account/link', { method: 'POST', body });
  }

  /** GET /api/v1/telegram/admin/analytics · operationId: telegram_analytics_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_analytics_2(): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/analytics', { method: 'GET' });
  }

  /** GET /api/v1/telegram/admin/config · operationId: telegram_getConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_getConfig_2(): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/config', { method: 'GET' });
  }

  /** POST /api/v1/telegram/admin/config · operationId: telegram_updateConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_updateConfig_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/config', { method: 'POST', body });
  }

  /** POST /api/v1/telegram/admin/disconnect · operationId: telegram_disconnect_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_disconnect_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/disconnect', { method: 'POST', body });
  }

  /** GET /api/v1/telegram/admin/health · operationId: telegram_health_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_health_2(): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/health', { method: 'GET' });
  }

  /** POST /api/v1/telegram/admin/set-webhook · operationId: telegram_setWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_setWebhook_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/set-webhook', { method: 'POST', body });
  }

  /** POST /api/v1/telegram/admin/test-connection · operationId: telegram_testConnection_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_testConnection_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/test-connection', { method: 'POST', body });
  }

  /** GET /api/v1/telegram/admin/usage · operationId: telegram_usage_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_usage_2(): Promise<unknown> {
    return this.client.request('/api/v1/telegram/admin/usage', { method: 'GET' });
  }

  /** POST /api/v1/telegram/checkout/resume · operationId: telegram_resumeCheckout_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_resumeCheckout_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/checkout/resume', { method: 'POST', body });
  }

  /** POST /api/v1/telegram/mini-app/session · operationId: telegram_miniAppSession_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_miniAppSession_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/mini-app/session', { method: 'POST', body });
  }

  /** GET /api/v1/telegram/vendor/config · operationId: telegram_vendorTelegramConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_vendorTelegramConfig_2(): Promise<unknown> {
    return this.client.request('/api/v1/telegram/vendor/config', { method: 'GET' });
  }

  /** POST /api/v1/telegram/webhook · operationId: telegram_webhookEvent_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async telegram_webhookEvent_2(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/telegram/webhook', { method: 'POST', body });
  }

  /** GET /api/v1/tenants/tenants · operationId: saasTenant_listTenants · requires bearer JWT (tenant scoping server-side via RLS) */
  async saasTenant_listTenants(): Promise<unknown> {
    return this.client.request('/api/v1/tenants/tenants', { method: 'GET' });
  }

  /** POST /api/v1/tenants/tenants · operationId: saasTenant_createTenant · requires bearer JWT (tenant scoping server-side via RLS) */
  async saasTenant_createTenant(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/tenants/tenants', { method: 'POST', body });
  }

  /** POST /api/v1/tenants/tenants/{id}/subscriptions · operationId: saasTenant_createSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
  async saasTenant_createSubscription(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/tenants/tenants/{id}/subscriptions', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/tenants/tenants/{id}/usage · operationId: saasTenant_recordUsage · requires bearer JWT (tenant scoping server-side via RLS) */
  async saasTenant_recordUsage(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/tenants/tenants/{id}/usage', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/themes/branding-footer · operationId: themeStudio_brandingFooter · requires bearer JWT (tenant scoping server-side via RLS) */
  async themeStudio_brandingFooter(): Promise<unknown> {
    return this.client.request('/api/v1/themes/branding-footer', { method: 'GET' });
  }

  /** POST /api/v1/themes/branding-footer · operationId: themeStudio_upsertBrandingFooter · requires bearer JWT (tenant scoping server-side via RLS) */
  async themeStudio_upsertBrandingFooter(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/themes/branding-footer', { method: 'POST', body });
  }

  /** GET /api/v1/themes/packages · operationId: themeStudio_listPackages · requires bearer JWT (tenant scoping server-side via RLS) */
  async themeStudio_listPackages(): Promise<unknown> {
    return this.client.request('/api/v1/themes/packages', { method: 'GET' });
  }

  /** POST /api/v1/themes/packages · operationId: themeStudio_createPackage · requires bearer JWT (tenant scoping server-side via RLS) */
  async themeStudio_createPackage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/themes/packages', { method: 'POST', body });
  }

  /** GET /api/v1/tripgic/services · operationId: tripgic_get_services · public endpoint (no bearer token required) */
  async tripgic_get_services(): Promise<unknown> {
    return this.client.request('/api/v1/tripgic/services', { method: 'GET' });
  }

  /** POST /api/v1/trust-reputation/adjustments · operationId: trustReputation_recordAdjustment · requires bearer JWT (tenant scoping server-side via RLS) */
  async trustReputation_recordAdjustment(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/trust-reputation/adjustments', { method: 'POST', body });
  }

  /** POST /api/v1/trust-reputation/audit · operationId: trustReputation_logAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async trustReputation_logAudit(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/trust-reputation/audit', { method: 'POST', body });
  }

  /** POST /api/v1/trust-reputation/factors · operationId: trustReputation_addFactor · requires bearer JWT (tenant scoping server-side via RLS) */
  async trustReputation_addFactor(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/trust-reputation/factors', { method: 'POST', body });
  }

  /** GET /api/v1/trust-reputation/scores · operationId: trustReputation_listScores · requires bearer JWT (tenant scoping server-side via RLS) */
  async trustReputation_listScores(): Promise<unknown> {
    return this.client.request('/api/v1/trust-reputation/scores', { method: 'GET' });
  }

  /** POST /api/v1/trust-reputation/scores · operationId: trustReputation_upsertScore · requires bearer JWT (tenant scoping server-side via RLS) */
  async trustReputation_upsertScore(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/trust-reputation/scores', { method: 'POST', body });
  }

  /** GET /api/v1/unified-products/{id} · operationId: unifiedProduct_getProduct · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_getProduct(id: string): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/unified-products/{id}/attributes · operationId: unifiedProduct_createAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createAttribute(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/attributes', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/animal · operationId: unifiedProduct_createAnimalExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createAnimalExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/animal', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/booking · operationId: unifiedProduct_createBookingExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createBookingExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/booking', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/community · operationId: unifiedProduct_createCommunityExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createCommunityExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/community', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/course · operationId: unifiedProduct_createCourseExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createCourseExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/course', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/membership · operationId: unifiedProduct_createMembershipExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createMembershipExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/membership', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/service · operationId: unifiedProduct_createServiceExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createServiceExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/service', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/extension/stream · operationId: unifiedProduct_createStreamExt · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createStreamExt(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/extension/stream', { method: 'POST', pathParams: { id }, body });
  }

  /** PUT /api/v1/unified-products/{id}/type · operationId: unifiedProduct_setType · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_setType(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/type', { method: 'PUT', pathParams: { id }, body });
  }

  /** POST /api/v1/unified-products/{id}/variations · operationId: unifiedProduct_createVariation · requires bearer JWT (tenant scoping server-side via RLS) */
  async unifiedProduct_createVariation(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/unified-products/{id}/variations', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/users · operationId: user_listUsers · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_listUsers(): Promise<unknown> {
    return this.client.request('/api/v1/users', { method: 'GET' });
  }

  /** GET /api/v1/users/{id} · operationId: user_getUserById · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_getUserById(id: string): Promise<unknown> {
    return this.client.request('/api/v1/users/{id}', { method: 'GET', pathParams: { id } });
  }

  /** PUT /api/v1/users/{id}/role · operationId: user_updateUserRole · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_updateUserRole(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/users/{id}/role', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/users/{id}/status · operationId: user_updateUserStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_updateUserStatus(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/users/{id}/status', { method: 'PUT', pathParams: { id }, body });
  }

  /** PUT /api/v1/users/change-password · operationId: user_changePassword · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_changePassword(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/users/change-password', { method: 'PUT', body });
  }

  /** GET /api/v1/users/profile · operationId: user_getProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_getProfile(): Promise<unknown> {
    return this.client.request('/api/v1/users/profile', { method: 'GET' });
  }

  /** PUT /api/v1/users/profile · operationId: user_updateProfile · requires bearer JWT (tenant scoping server-side via RLS) */
  async user_updateProfile(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/users/profile', { method: 'PUT', body });
  }

  /** GET /api/v1/vendor-payouts/dashboard · operationId: vendorPayout_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/dashboard', { method: 'GET' });
  }

  /** GET /api/v1/vendor-payouts/earnings · operationId: vendorPayout_earnings · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_earnings(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/earnings', { method: 'GET' });
  }

  /** GET /api/v1/vendor-payouts/finance · operationId: vendorPayout_financeDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_financeDashboard(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/finance', { method: 'GET' });
  }

  /** GET /api/v1/vendor-payouts/funding · operationId: vendorPayout_fundingAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_fundingAccounts(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/funding', { method: 'GET' });
  }

  /** PUT /api/v1/vendor-payouts/funding/balance · operationId: vendorPayout_setProviderBalance · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_setProviderBalance(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/funding/balance', { method: 'PUT', body });
  }

  /** POST /api/v1/vendor-payouts/orders/{orderId}/confirm-completion · operationId: vendorPayout_completionConfirmation · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_completionConfirmation(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/orders/{orderId}/confirm-completion', { method: 'POST', pathParams: { orderId }, body });
  }

  /** POST /api/v1/vendor-payouts/orders/{orderId}/confirm-delivery · operationId: vendorPayout_deliveryConfirmation · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_deliveryConfirmation(orderId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/orders/{orderId}/confirm-delivery', { method: 'POST', pathParams: { orderId }, body });
  }

  /** GET /api/v1/vendor-payouts/policy · operationId: vendorPayout_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_getPolicy(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/policy', { method: 'GET' });
  }

  /** PUT /api/v1/vendor-payouts/policy · operationId: vendorPayout_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_updatePolicy(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/policy', { method: 'PUT', body });
  }

  /** POST /api/v1/vendor-payouts/reconcile · operationId: vendorPayout_reconcile · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_reconcile(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/reconcile', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-payouts/run-sweep · operationId: vendorPayout_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_runSweep(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/run-sweep', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-payouts/settlements · operationId: vendorPayout_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_listSettlements(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements', { method: 'GET' });
  }

  /** GET /api/v1/vendor-payouts/settlements/{id} · operationId: vendorPayout_settlementDetail · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_settlementDetail(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/vendor-payouts/settlements/{id}/approve · operationId: vendorPayout_approve · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_approve(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-payouts/settlements/{id}/cancel · operationId: vendorPayout_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_cancel(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/cancel', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-payouts/settlements/{id}/hold · operationId: vendorPayout_hold · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_hold(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/hold', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/vendor-payouts/settlements/{id}/ledger · operationId: vendorPayout_settlementLedger · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_settlementLedger(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/ledger', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/vendor-payouts/settlements/{id}/release · operationId: vendorPayout_release · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_release(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/release', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-payouts/settlements/{id}/retry · operationId: vendorPayout_retry · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_retry(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/retry', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-payouts/settlements/{id}/sync-funding · operationId: vendorPayout_syncFunding · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_syncFunding(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/settlements/{id}/sync-funding', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-payouts/webhooks/{provider} · operationId: vendorPayout_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorPayout_payoutWebhook(provider: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-payouts/webhooks/{provider}', { method: 'POST', pathParams: { provider }, body });
  }

  /** GET /api/v1/vendor-products · operationId: vendorProduct_list · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_list(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products · operationId: vendorProduct_save · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_save(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/{id} · operationId: vendorProduct_detail · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_detail(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/vendor-products/{id}/duplicate · operationId: vendorProduct_duplicate · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_duplicate(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}/duplicate', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-products/{id}/inventory/adjust · operationId: vendorProduct_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_adjustInventory(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}/inventory/adjust', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/vendor-products/{id}/inventory/history · operationId: vendorProduct_inventoryHistoryHandler · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_inventoryHistoryHandler(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}/inventory/history', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/vendor-products/{id}/media/reorder · operationId: vendorProduct_reorderMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_reorderMedia(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}/media/reorder', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-products/{id}/publish · operationId: vendorProduct_publish · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_publish(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}/publish', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/vendor-products/{id}/publish-check · operationId: vendorProduct_publishCheck · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_publishCheck(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/{id}/publish-check', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/vendor-products/ai/assist · operationId: vendorProduct_aiAssist · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_aiAssist(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/ai/assist', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/analytics/overview · operationId: vendorProduct_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_analytics(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/analytics/overview', { method: 'GET' });
  }

  /** GET /api/v1/vendor-products/barcode/{code} · operationId: vendorProduct_barcodeLookup · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_barcodeLookup(code: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/barcode/{code}', { method: 'GET', pathParams: { code } });
  }

  /** POST /api/v1/vendor-products/bulk · operationId: vendorProduct_bulk · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_bulk(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/bulk', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/capabilities · operationId: vendorProduct_mediaCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_mediaCapabilities(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/capabilities', { method: 'GET' });
  }

  /** GET /api/v1/vendor-products/categories/{categoryId}/attributes · operationId: vendorProduct_categoryAttributes · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_categoryAttributes(categoryId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/categories/{categoryId}/attributes', { method: 'GET', pathParams: { categoryId } });
  }

  /** GET /api/v1/vendor-products/categories/tree · operationId: vendorProduct_categories · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_categories(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/categories/tree', { method: 'GET' });
  }

  /** GET /api/v1/vendor-products/drafts · operationId: vendorProduct_listDrafts · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_listDrafts(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/drafts', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/drafts · operationId: vendorProduct_saveDraft · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_saveDraft(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/drafts', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_getDraft · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_getDraft(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/drafts/{id}', { method: 'GET', pathParams: { id } });
  }

  /** DELETE /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_deleteDraft · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_deleteDraft(id: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/drafts/{id}', { method: 'DELETE', pathParams: { id } });
  }

  /** POST /api/v1/vendor-products/export · operationId: vendorProduct_exportProducts · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_exportProducts(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/export', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-products/import · operationId: vendorProduct_startImport · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_startImport(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/import', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/import/jobs · operationId: vendorProduct_listJobs · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_listJobs(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/import/jobs', { method: 'GET' });
  }

  /** GET /api/v1/vendor-products/import/jobs/{jobId} · operationId: vendorProduct_getJob · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_getJob(jobId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/import/jobs/{jobId}', { method: 'GET', pathParams: { jobId } });
  }

  /** POST /api/v1/vendor-products/import/jobs/{jobId}/confirm · operationId: vendorProduct_confirmImport · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_confirmImport(jobId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/import/jobs/{jobId}/confirm', { method: 'POST', pathParams: { jobId }, body });
  }

  /** GET /api/v1/vendor-products/import/template · operationId: vendorProduct_importTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_importTemplate(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/import/template', { method: 'GET' });
  }

  /** GET /api/v1/vendor-products/limits · operationId: vendorProduct_limits · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_limits(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/limits', { method: 'GET' });
  }

  /** GET /api/v1/vendor-products/media · operationId: vendorProduct_mediaLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_mediaLibrary(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media', { method: 'GET' });
  }

  /** PATCH /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_updateMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_updateMedia(mediaId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media/{mediaId}', { method: 'PATCH', pathParams: { mediaId }, body });
  }

  /** DELETE /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_deleteMedia(mediaId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media/{mediaId}', { method: 'DELETE', pathParams: { mediaId } });
  }

  /** POST /api/v1/vendor-products/media/crop-image · operationId: vendorProduct_cropImage · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_cropImage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media/crop-image', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-products/media/remove-background · operationId: vendorProduct_removeBg · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_removeBg(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media/remove-background', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-products/media/upload-file · operationId: vendorProduct_uploadFile · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_uploadFile(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media/upload-file', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-products/media/upload-image · operationId: vendorProduct_uploadImage · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_uploadImage(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/media/upload-image', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/promotions · operationId: vendorProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_listPromotions(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/promotions', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/promotions · operationId: vendorProduct_createPromotion · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_createPromotion(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/promotions', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/reviews · operationId: vendorProduct_reviews · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_reviews(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/reviews', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/reviews/{reviewId}/reply · operationId: vendorProduct_replyReview · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_replyReview(reviewId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/reviews/{reviewId}/reply', { method: 'POST', pathParams: { reviewId }, body });
  }

  /** POST /api/v1/vendor-products/seo/suggest · operationId: vendorProduct_seoSuggest · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_seoSuggest(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/seo/suggest', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/stats · operationId: vendorProduct_stats · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_stats(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/stats', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/sync · operationId: vendorProduct_startSync · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_startSync(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/sync', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-products/variations/combinations · operationId: vendorProduct_variationCombinations · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_variationCombinations(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/variations/combinations', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/warehouses · operationId: vendorProduct_listWarehouses · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_listWarehouses(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/warehouses · operationId: vendorProduct_createWarehouse · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_createWarehouse(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_warehouseStock · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_warehouseStock(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses/stock', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_upsertWarehouseStock · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_upsertWarehouseStock(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses/stock', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_listTransfers(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses/transfers', { method: 'GET' });
  }

  /** POST /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_createTransfer(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses/transfers', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-products/warehouses/transfers/{transferId}/complete · operationId: vendorProduct_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorProduct_completeTransfer(transferId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-products/warehouses/transfers/{transferId}/complete', { method: 'POST', pathParams: { transferId }, body });
  }

  /** GET /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_listAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listAccounts(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/accounts', { method: 'GET' });
  }

  /** POST /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_upsertAccount · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_upsertAccount(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/accounts', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-settlements/accounts/pending · operationId: vendorSettlement_listPendingAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listPendingAccounts(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/accounts/pending', { method: 'GET' });
  }

  /** GET /api/v1/vendor-settlements/audit · operationId: vendorSettlement_listAudit · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listAudit(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/audit', { method: 'GET' });
  }

  /** GET /api/v1/vendor-settlements/batches · operationId: vendorSettlement_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listBatches(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/batches', { method: 'GET' });
  }

  /** POST /api/v1/vendor-settlements/batches · operationId: vendorSettlement_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_createBatch(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/batches', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-settlements/batches/{id}/submit · operationId: vendorSettlement_submitBatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_submitBatch(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/batches/{id}/submit', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/daily-job · operationId: vendorSettlement_runDailyJob · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_runDailyJob(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/daily-job', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-settlements/dashboard · operationId: vendorSettlement_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_dashboard(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/dashboard', { method: 'GET' });
  }

  /** GET /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_listFunds · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listFunds(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/funds-checks', { method: 'GET' });
  }

  /** POST /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_recordFunds · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_recordFunds(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/funds-checks', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-settlements/rules · operationId: vendorSettlement_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listRules(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/rules', { method: 'GET' });
  }

  /** POST /api/v1/vendor-settlements/rules · operationId: vendorSettlement_upsertRule · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_upsertRule(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/rules', { method: 'POST', body });
  }

  /** GET /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listSettlements(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements', { method: 'GET' });
  }

  /** POST /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_createSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_createSettlement(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements', { method: 'POST', body });
  }

  /** POST /api/v1/vendor-settlements/settlements/{id}/approve · operationId: vendorSettlement_approveSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_approveSettlement(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements/{id}/approve', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/settlements/{id}/eligibility · operationId: vendorSettlement_checkEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_checkEligibility(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements/{id}/eligibility', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/settlements/{id}/hold · operationId: vendorSettlement_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_holdSettlement(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements/{id}/hold', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/settlements/{id}/release · operationId: vendorSettlement_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_releaseSettlement(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements/{id}/release', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/settlements/{id}/transfer · operationId: vendorSettlement_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_createTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/settlements/{id}/transfer', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/vendor-settlements/transfers · operationId: vendorSettlement_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_listTransfers(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/transfers', { method: 'GET' });
  }

  /** POST /api/v1/vendor-settlements/transfers/{id}/complete · operationId: vendorSettlement_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_completeTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/transfers/{id}/complete', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/transfers/{id}/fail · operationId: vendorSettlement_failTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_failTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/transfers/{id}/fail', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/vendor-settlements/transfers/{id}/submit · operationId: vendorSettlement_submitTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSettlement_submitTransfer(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-settlements/transfers/{id}/submit', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/vendor-sla/me · operationId: vendorSla_getMySlaScore · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSla_getMySlaScore(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-sla/me', { method: 'GET' });
  }

  /** PUT /api/v1/vendor-sla/me/config · operationId: vendorSla_updateMySlaConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSla_updateMySlaConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-sla/me/config', { method: 'PUT', body });
  }

  /** GET /api/v1/vendor-sla/vendors/{vendorId} · operationId: vendorSla_getVendorSlaScore · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSla_getVendorSlaScore(vendorId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor-sla/vendors/{vendorId}', { method: 'GET', pathParams: { vendorId } });
  }

  /** GET /api/v1/vendor-success/benchmark · operationId: vendorSuccess_benchmark · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSuccess_benchmark(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-success/benchmark', { method: 'GET' });
  }

  /** GET /api/v1/vendor-success/coach · operationId: vendorSuccess_coach · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSuccess_coach(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-success/coach', { method: 'GET' });
  }

  /** GET /api/v1/vendor-success/health-score · operationId: vendorSuccess_healthScore · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSuccess_healthScore(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-success/health-score', { method: 'GET' });
  }

  /** GET /api/v1/vendor-success/performance · operationId: vendorSuccess_performance · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSuccess_performance(): Promise<unknown> {
    return this.client.request('/api/v1/vendor-success/performance', { method: 'GET' });
  }

  /** POST /api/v1/vendor-success/performance · operationId: vendorSuccess_record · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorSuccess_record(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor-success/performance', { method: 'POST', body });
  }

  /** POST /api/v1/vendor/delivery/exceptions/{exceptionId}/resolve · operationId: vendorDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_resolveException(exceptionId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/exceptions/{exceptionId}/resolve', { method: 'POST', pathParams: { exceptionId }, body });
  }

  /** GET /api/v1/vendor/delivery/orders · operationId: vendorDelivery_listFulfilments · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_listFulfilments(): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders', { method: 'GET' });
  }

  /** POST /api/v1/vendor/delivery/orders/{groupId}/accept · operationId: vendorDelivery_acceptOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_acceptOrder(groupId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders/{groupId}/accept', { method: 'POST', pathParams: { groupId }, body });
  }

  /** POST /api/v1/vendor/delivery/orders/{groupId}/dispatch · operationId: vendorDelivery_dispatch · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_dispatch(groupId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders/{groupId}/dispatch', { method: 'POST', pathParams: { groupId }, body });
  }

  /** POST /api/v1/vendor/delivery/orders/{groupId}/prepared · operationId: vendorDelivery_markPrepared · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_markPrepared(groupId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders/{groupId}/prepared', { method: 'POST', pathParams: { groupId }, body });
  }

  /** POST /api/v1/vendor/delivery/orders/{groupId}/ready · operationId: vendorDelivery_markReady · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_markReady(groupId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders/{groupId}/ready', { method: 'POST', pathParams: { groupId }, body });
  }

  /** POST /api/v1/vendor/delivery/orders/{groupId}/reject · operationId: vendorDelivery_rejectOrder · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_rejectOrder(groupId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders/{groupId}/reject', { method: 'POST', pathParams: { groupId }, body });
  }

  /** GET /api/v1/vendor/delivery/orders/{orderId}/tracking · operationId: vendorDelivery_orderTracking · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_orderTracking(orderId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/orders/{orderId}/tracking', { method: 'GET', pathParams: { orderId } });
  }

  /** GET /api/v1/vendor/delivery/performance · operationId: vendorDelivery_performance · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_performance(): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/performance', { method: 'GET' });
  }

  /** GET /api/v1/vendor/delivery/returns · operationId: vendorDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_listReturns(): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/returns', { method: 'GET' });
  }

  /** POST /api/v1/vendor/delivery/returns/{returnId}/arrange · operationId: vendorDelivery_arrangeReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_arrangeReturn(returnId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/returns/{returnId}/arrange', { method: 'POST', pathParams: { returnId }, body });
  }

  /** POST /api/v1/vendor/delivery/returns/{returnId}/inspect · operationId: vendorDelivery_inspectReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_inspectReturn(returnId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/returns/{returnId}/inspect', { method: 'POST', pathParams: { returnId }, body });
  }

  /** POST /api/v1/vendor/delivery/returns/{returnId}/receive · operationId: vendorDelivery_receiveReturn · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_receiveReturn(returnId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/returns/{returnId}/receive', { method: 'POST', pathParams: { returnId }, body });
  }

  /** GET /api/v1/vendor/delivery/shipments/{shipmentId} · operationId: vendorDelivery_shipmentDetail · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_shipmentDetail(shipmentId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/shipments/{shipmentId}', { method: 'GET', pathParams: { shipmentId } });
  }

  /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/cancel · operationId: vendorDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_cancelShipment(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/shipments/{shipmentId}/cancel', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/exceptions · operationId: vendorDelivery_raiseException · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_raiseException(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/shipments/{shipmentId}/exceptions', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** GET /api/v1/vendor/delivery/shipments/{shipmentId}/label · operationId: vendorDelivery_label · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_label(shipmentId: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/shipments/{shipmentId}/label', { method: 'GET', pathParams: { shipmentId } });
  }

  /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/waybill · operationId: vendorDelivery_recordWaybill · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_recordWaybill(shipmentId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/shipments/{shipmentId}/waybill', { method: 'POST', pathParams: { shipmentId }, body });
  }

  /** GET /api/v1/vendor/delivery/track/{trackingNumber} · operationId: vendorDelivery_trackByNumber · requires bearer JWT (tenant scoping server-side via RLS) */
  async vendorDelivery_trackByNumber(trackingNumber: string): Promise<unknown> {
    return this.client.request('/api/v1/vendor/delivery/track/{trackingNumber}', { method: 'GET', pathParams: { trackingNumber } });
  }

  /** GET /api/v1/visitor-intelligence/analytics · operationId: visitorIntelligence_analyticsSummary · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_analyticsSummary(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/analytics', { method: 'GET' });
  }

  /** GET /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_getConfig(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/config', { method: 'GET' });
  }

  /** PUT /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_updateConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/config', { method: 'PUT', body });
  }

  /** GET /api/v1/visitor-intelligence/map · operationId: visitorIntelligence_liveMap · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_liveMap(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/map', { method: 'GET' });
  }

  /** GET /api/v1/visitor-intelligence/online · operationId: visitorIntelligence_online · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_online(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/online', { method: 'GET' });
  }

  /** GET /api/v1/visitor-intelligence/realtime/stream · operationId: visitorIntelligence_realtimeStream · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_realtimeStream(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/realtime/stream', { method: 'GET' });
  }

  /** GET /api/v1/visitor-intelligence/reports · operationId: visitorIntelligence_reports · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_reports(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/reports', { method: 'GET' });
  }

  /** POST /api/v1/visitor-intelligence/session/end · operationId: visitorIntelligence_endSession · public endpoint (no bearer token required) */
  async visitorIntelligence_endSession(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/session/end', { method: 'POST', body });
  }

  /** POST /api/v1/visitor-intelligence/track · operationId: visitorIntelligence_track · public endpoint (no bearer token required) */
  async visitorIntelligence_track(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/track', { method: 'POST', body });
  }

  /** GET /api/v1/visitor-intelligence/traffic-sources · operationId: visitorIntelligence_trafficSources · requires bearer JWT (tenant scoping server-side via RLS) */
  async visitorIntelligence_trafficSources(): Promise<unknown> {
    return this.client.request('/api/v1/visitor-intelligence/traffic-sources', { method: 'GET' });
  }

  /** GET /api/v1/voice/calls · operationId: voiceCall_listMyCalls · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_listMyCalls(): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls', { method: 'GET' });
  }

  /** POST /api/v1/voice/calls · operationId: voiceCall_initiateCall · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_initiateCall(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls', { method: 'POST', body });
  }

  /** GET /api/v1/voice/calls/{id} · operationId: voiceCall_getCall · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_getCall(id: string): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}', { method: 'GET', pathParams: { id } });
  }

  /** POST /api/v1/voice/calls/{id}/accept · operationId: voiceCall_acceptCall · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_acceptCall(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}/accept', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/voice/calls/{id}/answer · operationId: voiceCall_relaySignal_2 · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_relaySignal_2(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}/answer', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/voice/calls/{id}/end · operationId: voiceCall_endCall · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_endCall(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}/end', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/voice/calls/{id}/ice · operationId: voiceCall_relaySignal_3 · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_relaySignal_3(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}/ice', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/voice/calls/{id}/offer · operationId: voiceCall_relaySignal · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_relaySignal(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}/offer', { method: 'POST', pathParams: { id }, body });
  }

  /** POST /api/v1/voice/calls/{id}/reject · operationId: voiceCall_rejectCall · requires bearer JWT (tenant scoping server-side via RLS) */
  async voiceCall_rejectCall(id: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/voice/calls/{id}/reject', { method: 'POST', pathParams: { id }, body });
  }

  /** GET /api/v1/wallet · operationId: wallet_getMyWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_getMyWallet(): Promise<unknown> {
    return this.client.request('/api/v1/wallet', { method: 'GET' });
  }

  /** GET /api/v1/wallet/{userId} · operationId: wallet_getUserWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_getUserWallet(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/wallet/{userId}', { method: 'GET', pathParams: { userId } });
  }

  /** POST /api/v1/wallet/{userId}/freeze · operationId: wallet_freezeWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_freezeWallet(userId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wallet/{userId}/freeze', { method: 'POST', pathParams: { userId }, body });
  }

  /** GET /api/v1/wallet/{userId}/reconcile · operationId: wallet_reconcileUserWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_reconcileUserWallet(userId: string): Promise<unknown> {
    return this.client.request('/api/v1/wallet/{userId}/reconcile', { method: 'GET', pathParams: { userId } });
  }

  /** POST /api/v1/wallet/{userId}/unfreeze · operationId: wallet_unfreezeWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_unfreezeWallet(userId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wallet/{userId}/unfreeze', { method: 'POST', pathParams: { userId }, body });
  }

  /** POST /api/v1/wallet/fund · operationId: wallet_fundMyWallet · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_fundMyWallet(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wallet/fund', { method: 'POST', body });
  }

  /** POST /api/v1/wallet/redeem-gift-card · operationId: wallet_redeemGiftCard · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_redeemGiftCard(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wallet/redeem-gift-card', { method: 'POST', body });
  }

  /** GET /api/v1/wallet/stats · operationId: wallet_getWalletStats · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_getWalletStats(): Promise<unknown> {
    return this.client.request('/api/v1/wallet/stats', { method: 'GET' });
  }

  /** GET /api/v1/wallet/transactions · operationId: wallet_getTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_getTransactions(): Promise<unknown> {
    return this.client.request('/api/v1/wallet/transactions', { method: 'GET' });
  }

  /** POST /api/v1/wallet/withdraw · operationId: wallet_withdraw · requires bearer JWT (tenant scoping server-side via RLS) */
  async wallet_withdraw(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wallet/withdraw', { method: 'POST', body });
  }

  /** POST /api/v1/webhooks/delivery/{providerCode} · operationId: deliveryWebhook_receiveWebhook · public endpoint (no bearer token required) */
  async deliveryWebhook_receiveWebhook(providerCode: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/webhooks/delivery/{providerCode}', { method: 'POST', pathParams: { providerCode }, body });
  }

  /** GET /api/v1/whatsapp/admin/analytics · operationId: whatsApp_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_analytics(): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/admin/analytics', { method: 'GET' });
  }

  /** GET /api/v1/whatsapp/admin/config · operationId: whatsApp_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_getConfig(): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/admin/config', { method: 'GET' });
  }

  /** POST /api/v1/whatsapp/admin/config · operationId: whatsApp_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_updateConfig(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/admin/config', { method: 'POST', body });
  }

  /** GET /api/v1/whatsapp/admin/health · operationId: whatsApp_health · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_health(): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/admin/health', { method: 'GET' });
  }

  /** GET /api/v1/whatsapp/admin/usage · operationId: whatsApp_usage · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_usage(): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/admin/usage', { method: 'GET' });
  }

  /** POST /api/v1/whatsapp/checkout/resume · operationId: whatsApp_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_resumeCheckout(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/checkout/resume', { method: 'POST', body });
  }

  /** GET /api/v1/whatsapp/webhook · operationId: whatsApp_webhookVerify · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_webhookVerify(): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/webhook', { method: 'GET' });
  }

  /** POST /api/v1/whatsapp/webhook · operationId: whatsApp_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS) */
  async whatsApp_webhookEvent(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/whatsapp/webhook', { method: 'POST', body });
  }

  /** GET /api/v1/wishlist · operationId: wishlist_getMyWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_getMyWishlist(): Promise<unknown> {
    return this.client.request('/api/v1/wishlist', { method: 'GET' });
  }

  /** POST /api/v1/wishlist · operationId: wishlist_addToWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_addToWishlist(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wishlist', { method: 'POST', body });
  }

  /** DELETE /api/v1/wishlist/{productId} · operationId: wishlist_removeFromWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_removeFromWishlist(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/{productId}', { method: 'DELETE', pathParams: { productId } });
  }

  /** GET /api/v1/wishlist/{productId}/status · operationId: wishlist_isInWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_isInWishlist(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/{productId}/status', { method: 'GET', pathParams: { productId } });
  }

  /** POST /api/v1/wishlist/alerts · operationId: wishlist_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_upsertAlert(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/alerts', { method: 'POST', body });
  }

  /** GET /api/v1/wishlist/alerts/{productId} · operationId: wishlist_getAlertStatus · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_getAlertStatus(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/alerts/{productId}', { method: 'GET', pathParams: { productId } });
  }

  /** DELETE /api/v1/wishlist/alerts/{productId} · operationId: wishlist_disableAlert · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_disableAlert(productId: string): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/alerts/{productId}', { method: 'DELETE', pathParams: { productId } });
  }

  /** POST /api/v1/wishlist/items/move · operationId: wishlist_moveItem · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_moveItem(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/items/move', { method: 'POST', body });
  }

  /** POST /api/v1/wishlist/lists · operationId: wishlist_createList · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_createList(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/lists', { method: 'POST', body });
  }

  /** PATCH /api/v1/wishlist/lists/{listId} · operationId: wishlist_renameList · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_renameList(listId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/lists/{listId}', { method: 'PATCH', pathParams: { listId }, body });
  }

  /** DELETE /api/v1/wishlist/lists/{listId} · operationId: wishlist_deleteList · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_deleteList(listId: string): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/lists/{listId}', { method: 'DELETE', pathParams: { listId } });
  }

  /** POST /api/v1/wishlist/lists/{listId}/share · operationId: wishlist_shareList · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_shareList(listId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/lists/{listId}/share', { method: 'POST', pathParams: { listId }, body });
  }

  /** GET /api/v1/wishlist/lists/mine · operationId: wishlist_myLists · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_myLists(): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/lists/mine', { method: 'GET' });
  }

  /** GET /api/v1/wishlist/price-drops · operationId: wishlist_priceDrops · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_priceDrops(): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/price-drops', { method: 'GET' });
  }

  /** GET /api/v1/wishlist/shared/{token} · operationId: wishlist_getSharedList · requires bearer JWT (tenant scoping server-side via RLS) */
  async wishlist_getSharedList(token: string): Promise<unknown> {
    return this.client.request('/api/v1/wishlist/shared/{token}', { method: 'GET', pathParams: { token } });
  }

  /** GET /api/v1/workflows · operationId: workflow_list · requires bearer JWT (tenant scoping server-side via RLS) */
  async workflow_list(): Promise<unknown> {
    return this.client.request('/api/v1/workflows', { method: 'GET' });
  }

  /** POST /api/v1/workflows · operationId: workflow_create · requires bearer JWT (tenant scoping server-side via RLS) */
  async workflow_create(body: Record<string, unknown>): Promise<unknown> {
    return this.client.request('/api/v1/workflows', { method: 'POST', body });
  }

  /** GET /api/v1/workflows/runs · operationId: workflow_runs · requires bearer JWT (tenant scoping server-side via RLS) */
  async workflow_runs(): Promise<unknown> {
    return this.client.request('/api/v1/workflows/runs', { method: 'GET' });
  }

}