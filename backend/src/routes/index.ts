import { globalLogisticsRoutes } from './globalLogistics.routes.js';
import { visitorIntelligenceRoutes } from './visitorIntelligence.routes.js';
import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { realtimeRoutes } from './realtime.routes.js';
import { userRoutes } from './user.routes.js';
import { adminRoutes } from './admin.routes.js';
import { apiGatewayRoutes } from './apiGateway.routes.js';
import { apiKeyRoutes } from './apiKey.routes.js';
import { apiLifecycleRoutes } from './apiLifecycle.routes.js';
import { apiMarketplaceRoutes } from './apiMarketplace.routes.js';
import { apiMonetizationRoutes } from './apiMonetization.routes.js';
import { appPermissionRoutes } from './appPermission.routes.js';
import { appReviewRoutes } from './appReview.routes.js';
import { appStoreAppRoutes } from './appStoreApp.routes.js';
import { appStoreVersionRoutes } from './appStoreVersion.routes.js';
import { architectureDecisionRoutes } from './architectureDecision.routes.js';
import { assessmentRoutes } from './assessment.routes.js';
import { assessmentResultRoutes } from './assessmentResult.routes.js';
import { assetRoutes } from './asset.routes.js';
import { assetAssignmentRoutes } from './assetAssignment.routes.js';
import { assetAuditRoutes } from './assetAudit.routes.js';
import { assetDepreciationRoutes } from './assetDepreciation.routes.js';
import { assetMaintenanceRoutes } from './assetMaintenance.routes.js';
import { attackPredictionRoutes } from './attackPrediction.routes.js';
import { auditLogRoutes } from './auditLog.routes.js';
import { b2bAccountRoutes } from './b2bAccount.routes.js';
import { b2bQuoteRoutes } from './b2bQuote.routes.js';
import { orderRoutes } from './order.routes.js';
import { escrowRoutes } from './escrow.routes.js';
import { walletRoutes } from './wallet.routes.js';
import { fraudRoutes } from './fraud.routes.js';
import { productRoutes } from './product.routes.js';
import { vendorProductRoutes } from './vendorProduct.routes.js';
import { adminProductRoutes } from './adminProduct.routes.js';
import { adminKnowledgeRoutes } from './adminKnowledge.routes.js';
import { subscriptionRoutes } from './subscription.routes.js';
import { reviewRoutes } from './review.routes.js';
import { wishlistRoutes } from './wishlist.routes.js';
import { affiliateRoutes } from './affiliate.routes.js';
import { eventRoutes } from './event.routes.js';
import { notificationRoutes } from './notification.routes.js';
import { analyticsRoutes } from './analytics.routes.js';
import { abTestRoutes } from './abTest.routes.js';
import { paymentRoutes } from './payment.routes.js';
import { chatRoutes } from './chat.routes.js';
import { livestreamRoutes } from './livestream.routes.js';
import { applauseRoutes } from './applause.routes.js';
import { shipmentRoutes } from './shipment.routes.js';
import { commissionRoutes } from './commission.routes.js';
import { securityRoutes } from './security.routes.js';
import { searchRoutes } from './search.routes.js';
import { storefrontRoutes } from './storefront.routes.js';
import { storeRoutes } from './store.routes.js';
import { foodRoutes } from './food.routes.js';
import { forumRoutes } from './forum.routes.js';
import { featureFlagRoutes } from './featureFlag.routes.js';
import { platformFeatureControlRoutes } from './platformFeatureControl.routes.js';
import { couponRoutes } from './coupon.routes.js';
import { flashSaleRoutes } from './flashSale.routes.js';
// Session 37 — Product Bidding & Highest-Bidder-Win Auctions
import { auctionRoutes } from './auction.routes.js';
import { auctionAdminRoutes } from './auctionAdmin.routes.js';
import { automotiveRoutes } from './automotive.routes.js';
import { automotiveAdminRoutes } from './automotiveAdmin.routes.js';
import { mobilityRoutes } from './mobility.routes.js';
import { mobilityAdminRoutes } from './mobilityAdmin.routes.js';
import { supplierRoutes } from './supplier.routes.js';
import { supplierAdminRoutes } from './supplierAdmin.routes.js';
import { monetizationRoutes } from './monetization.routes.js';
import { loyaltyRoutes } from './loyalty.routes.js';
import { legalRoutes } from './legal.routes.js';
import { blogRoutes } from './blog.routes.js';
import { disputeRoutes } from './dispute.routes.js';
import { vendorSlaRoutes } from './vendorSla.routes.js';
import { campaignRoutes } from './campaign.routes.js';
import { newsletterRoutes } from './newsletter.routes.js';
import { showLoveRoutes } from './showLove.routes.js';
import { bundleRoutes } from './bundle.routes.js';
import { refundRoutes } from './refund.routes.js';
import { pageBuilderRoutes } from './pageBuilder.routes.js';
import { nigerianServiceRoutes } from './nigerianService.routes.js';
import { smsRoutes, smsDeveloperRoutes } from './sms.routes.js';
import { flightBookingRoutes } from './flightBooking.routes.js';
import { smmPanelRoutes } from './smmPanel.routes.js';
import { visualBuilderRoutes } from './visualBuilder.routes.js';
import { homepageBuilderRoutes } from './homepageBuilder.routes.js';
import { voiceCallRoutes } from './voiceCall.routes.js';
import { creatorRoutes } from './creator.routes.js';
import { licensingRoutes } from './licensing.routes.js';
import { locationRoutes } from './location.routes.js';
import { securityCommRoutes } from './securityComm.routes.js';
import { accountSecurityRoutes } from './accountSecurity.routes.js';
import { securityReviewRoutes } from './securityReview.routes.js';
import { aiSOCRoutes } from './aiSOC.routes.js';
import { seoIntelligenceRoutes } from './seoIntelligence.routes.js';
import { unifiedProductRoutes } from './unifiedProduct.routes.js';
import { catalogRoutes } from './catalog.routes.js';
import { courseRoutes } from './course.routes.js';
import { appointmentRoutes } from './appointment.routes.js';
import { communityRoutes } from './community.routes.js';
import { installmentRoutes } from './installment.routes.js';
import { streamRoutes } from './stream.routes.js';
import { warehouseRoutes } from './warehouse.routes.js';
// WMPC Omnichannel POS & Retail Management (2026-10-31)
import { retailRoutes } from './retail.routes.js';
import { posRoutes } from './pos.routes.js';
import { adminRetailRoutes } from './adminRetail.routes.js';
import { b2bRoutes } from './b2b.routes.js';
import { workflowRoutes } from './workflow.routes.js';
import { developerPlatformRoutes } from './developerPlatform.routes.js';
import { enterprisePlatformRoutes } from './enterprisePlatform.routes.js';
import { ecosystemRoutes } from './ecosystem.routes.js';
import { operationsRoutes } from './operations.routes.js';
import { intelligenceRoutes } from './intelligence.routes.js';
import { commerceOSRoutes } from './commerceOS.routes.js';
import { promotionRoutes } from './promotion.routes.js';
import { aiRecommendationRoutes } from './aiRecommendation.routes.js';
import { returnRequestRoutes } from './returnRequest.routes.js';
import { vendorSuccessRoutes } from './vendorSuccess.routes.js';
import { aiAgentRoutes } from './aiAgent.routes.js';
import { biReportingRoutes } from './biReporting.routes.js';
import { omnichannelRoutes } from './omnichannel.routes.js';
import { cmsRoutes } from './cms.routes.js';
import { localizationRoutes } from './localization.routes.js';
import { subscriptionCommerceRoutes } from './subscriptionCommerce.routes.js';
import { erpIntegrationRoutes } from './erpIntegration.routes.js';
import { customer360Routes } from './customer360.routes.js';
import { dataGovernanceRoutes } from './dataGovernance.routes.js';
import { backupRecoveryRoutes } from './backupRecovery.routes.js';
import { notificationCenterRoutes } from './notificationCenter.routes.js';
import { featureManagementRoutes } from './featureManagement.routes.js';
import { appStoreRoutes } from './appStore.routes.js';
import { themeStudioRoutes } from './themeStudio.routes.js';
import { marketplaceFederationRoutes } from './marketplaceFederation.routes.js';
import { saasTenantRoutes } from './saasTenant.routes.js';
import { businessRuleRoutes } from './businessRule.routes.js';
import { knowledgeGraphRoutes } from './knowledgeGraph.routes.js';
import { digitalTwinRoutes } from './digitalTwin.routes.js';
import { taxIntelligenceRoutes } from './taxIntelligence.routes.js';
import { financialCrimeRoutes } from './financialCrime.routes.js';
import { supplyChainRoutes } from './supplyChain.routes.js';
import { logisticsNetworkRoutes } from './logisticsNetwork.routes.js';
import { governmentEditionRoutes } from './governmentEdition.routes.js';
import { governmentCatalogueRoutes } from './governmentCatalogue.routes.js';
import { governmentProviderRoutes } from './governmentProvider.routes.js';
import { learningPlatformRoutes } from './learningPlatform.routes.js';
import { communityPlatformRoutes } from './communityPlatform.routes.js';
import { dataPlatformRoutes } from './dataPlatform.routes.js';
import { integrationGatewayRoutes } from './integrationGateway.routes.js';
import { procurementRoutes } from './procurement.routes.js';
import { searchIntelligenceRoutes } from './searchIntelligence.routes.js';
import { consentPrivacyRoutes } from './consentPrivacy.routes.js';
import { schedulingCalendarRoutes } from './schedulingCalendar.routes.js';
import { formsBuilderRoutes } from './formsBuilder.routes.js';
import { secretsKeyManagementRoutes } from './secretsKeyManagement.routes.js';
import { superAdminConfigurationRoutes } from './superAdminConfiguration.routes.js';
import { finOpsRoutes } from './finOps.routes.js';
import { identityVerificationRoutes } from './identityVerification.routes.js';
import { trustReputationRoutes } from './trustReputation.routes.js';
import { experimentationRoutes } from './experimentation.routes.js';
import { governanceRepositoryRoutes } from './governanceRepository.routes.js';
import { aiAgentOsRoutes } from './aiAgentOs.routes.js';
import { aiWorkforceRoutes } from './aiWorkforce.routes.js';
import { digitalIdentityRoutes } from './digitalIdentity.routes.js';
import { enterpriseAssetRoutes } from './enterpriseAsset.routes.js';
import { contractLifecycleRoutes } from './contractLifecycle.routes.js';
import { masterDataRoutes } from './masterData.routes.js';
import { policyManagementRoutes } from './policyManagement.routes.js';
import { contentIntelligenceRoutes } from './contentIntelligence.routes.js';
import { collaborationRoutes } from './collaboration.routes.js';
import { edgeOfflineRoutes } from './edgeOffline.routes.js';
import { commandCenterRoutes } from './commandCenter.routes.js';
import { engineeringBlueprintRoutes } from './engineeringBlueprint.routes.js';
import { lowCodeRoutes } from './lowCode.routes.js';
import { integrationMarketplaceRoutes } from './integrationMarketplace.routes.js';
import { digitalTwinPlatformRoutes } from './digitalTwinPlatform.routes.js';
import { businessSimulationRoutes } from './businessSimulation.routes.js';
import { innovationLabRoutes } from './innovationLab.routes.js';
import { partnerEcosystemRoutes } from './partnerEcosystem.routes.js';
import { aiAgentMarketplaceRoutes } from './aiAgentMarketplace.routes.js';
import { organizationBuilderRoutes } from './organizationBuilder.routes.js';
import { knowledgeLearningRoutes } from './knowledgeLearning.routes.js';
import { marketplaceGovernanceRoutes } from './marketplaceGovernance.routes.js';
import { dataMeshRoutes } from './dataMesh.routes.js';
import { reliabilityPlatformRoutes } from './reliabilityPlatform.routes.js';
import { accessibilityFrameworkRoutes } from './accessibilityFramework.routes.js';
import { adrRoutes } from './adr.routes.js';
import { aiAuditLogRoutes } from './aiAuditLog.routes.js';
import { aiCommunityAssistantRoutes } from './aiCommunityAssistant.routes.js';
import { aiLearningAssistantRoutes } from './aiLearningAssistant.routes.js';
import { aiModelVersionRoutes } from './aiModelVersion.routes.js';
import { amlTransactionMonitoringRoutes } from './amlTransactionMonitoring.routes.js';
import { anomalyDetectionRoutes } from './anomalyDetection.routes.js';
import { aiTrainingDatasetRoutes } from './aiTrainingDataset.routes.js';
import { accessibilityComplianceRoutes } from './accessibilityCompliance.routes.js';
import { i18nPlatformRoutes } from './i18nPlatform.routes.js';
import { esgIntelligenceRoutes } from './esgIntelligence.routes.js';
import { decisionManagementRoutes } from './decisionManagement.routes.js';
import { documentationArchitectureRoutes } from './documentationArchitecture.routes.js';
import { commerceAssistantRoutes } from './commerceAssistant.routes.js';
import { productDiscoveryRoutes } from './productDiscovery.routes.js';
import { discoveryAdminRoutes } from './discoveryAdmin.routes.js';
import { professionalServiceRoutes } from './professionalService.routes.js';
import { privateSecurityRoutes } from './privateSecurity.routes.js';
import { aiAssistantRoutes } from './aiAssistant.routes.js';
import { certificationFrameworkRoutes } from './certificationFramework.routes.js';
import { maturityModelRoutes } from './maturityModel.routes.js';
import { governanceCharterRoutes } from './governanceCharter.routes.js';
import { giftCardPlatformRoutes } from './giftCardPlatform.routes.js';
import { giftCardStoreRoutes } from './giftCardStore.routes.js';
import { giftCardPublicApiRoutes } from './giftCardPublicApi.routes.js';
import { developerApiRoutes } from './developers.routes.js';
import { giftCardApiAdminRoutes } from './giftCardApiAdmin.routes.js';
import { giftCardAdminRoutes } from './giftCardAdmin.routes.js';
import { giftCardMerchantPaymentsRoutes } from './giftCardMerchantPayments.routes.js';
import { giftCardMerchantNetworkAdminRoutes } from './giftCardMerchantNetworkAdmin.routes.js';
import { deliveryFrameworkRoutes } from './deliveryFramework.routes.js';
// Delivery Service (2026-10-29) — customer checkout/tracking, vendor
// fulfilment, admin controls, provider webhooks.
import { deliveryRoutes } from './delivery.routes.js';
import { vendorDeliveryRoutes } from './vendorDelivery.routes.js';
import { adminDeliveryRoutes } from './adminDelivery.routes.js';
import { flightRoutes } from './flight.routes.js';
import { adminFlightRoutes } from './adminFlight.routes.js';
import { tripgicRoutes } from './tripgic.routes.js';
import { deliveryWebhookRoutes } from './deliveryWebhook.routes.js';
import { futureReadyStandardsRoutes } from './futureReadyStandards.routes.js';
import { globalReadinessRoutes } from './globalReadiness.routes.js';
import { externalGiftCardPaymentRoutes } from './externalGiftCardPayment.routes.js';
import { externalGiftCardMarketplaceRoutes } from './externalGiftCardMarketplace.routes.js';
import { customerCareWorkforceRoutes } from './customerCareWorkforce.routes.js';
import { unifiedCommerceEngineRoutes } from './unifiedCommerceEngine.routes.js';
import { productTypeEngineRoutes } from './productTypeEngine.routes.js';
import { revenueGuardianRoutes } from './revenueGuardian.routes.js';
import { paymentIntentEngineRoutes } from './paymentIntentEngine.routes.js';
import { paymentExecutionRoutes } from './paymentExecution.routes.js';
import { financialEventsRoutes } from './financialEvents.routes.js';
import { vendorSettlementRoutes } from './vendorSettlement.routes.js';
import { vendorPayoutRoutes } from './vendorPayout.routes.js';
import { invoiceRoutes } from './invoice.routes.js';
import { whatsAppRoutes } from './whatsApp.routes.js';
import { telegramRoutes } from './telegram.routes.js';
import { windelsRoutes } from './windels.routes.js';
import { marketplaceRfqRoutes } from './marketplaceRfq.routes.js';
// Pharmacy & Healthcare marketplace (2026-10-25) — regulated vertical over the
// existing catalogue; prescription gate lives in order.service.createOrder.
import { pharmacyRoutes } from './pharmacy.routes.js';
import { currencyRoutes } from './currency.routes.js';
import { observabilityRoutes } from './observability.routes.js';
import { animalMarketplaceRoutes } from './animalMarketplace.routes.js';
import { announcementRoutes } from './announcement.routes.js';
import { giftCardTradingRoutes } from './giftCardTrading.routes.js';
import { barcodeStudioRoutes } from './barcodeStudio.routes.js';

export const router = Router();

// API v1 routes
router.use('/auth', authRoutes);
router.use('/realtime', realtimeRoutes);
router.use('/users', userRoutes);
// Mounted before the `/admin` router so `/admin/knowledge/*` can never be
// swallowed by a broader admin path handler.
router.use('/admin/knowledge', adminKnowledgeRoutes);
router.use('/admin', adminRoutes);
router.use('/api-gateways', apiGatewayRoutes);
router.use('/api-keys', apiKeyRoutes);
router.use('/api-lifecycles', apiLifecycleRoutes);
router.use('/api-marketplaces', apiMarketplaceRoutes);
router.use('/api-monetization', apiMonetizationRoutes);
router.use('/app-permissions', appPermissionRoutes);
router.use('/app-reviews', appReviewRoutes);
router.use('/app-store-apps', appStoreAppRoutes);
router.use('/app-store-versions', appStoreVersionRoutes);
router.use('/architecture-decisions', architectureDecisionRoutes);
router.use('/assessments', assessmentRoutes);
router.use('/assessment-results', assessmentResultRoutes);
router.use('/assets', assetRoutes);
router.use('/asset-assignments', assetAssignmentRoutes);
router.use('/asset-audits', assetAuditRoutes);
router.use('/asset-depreciation', assetDepreciationRoutes);
router.use('/asset-maintenance', assetMaintenanceRoutes);
router.use('/attack-predictions', attackPredictionRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/b2b-accounts', b2bAccountRoutes);
router.use('/b2b-quotes', b2bQuoteRoutes);
router.use('/adrs', adrRoutes);
router.use('/ai-audit-logs', aiAuditLogRoutes);
router.use('/ai-community-assistants', aiCommunityAssistantRoutes);
router.use('/ai-learning-assistants', aiLearningAssistantRoutes);
router.use('/ai-model-versions', aiModelVersionRoutes);
router.use('/ai-training-datasets', aiTrainingDatasetRoutes);
router.use('/aml-monitoring', amlTransactionMonitoringRoutes);
router.use('/anomaly-detection', anomalyDetectionRoutes);
router.use('/orders', orderRoutes);
router.use('/escrow', escrowRoutes);
router.use('/wallet', walletRoutes);
router.use('/fraud', fraudRoutes);

// WMPC Animal & Livestock commerce capability — extends, never duplicates.
router.use('/animal-marketplace', animalMarketplaceRoutes);
router.use('/announcements', announcementRoutes);

// Session 3 routes
router.use('/products', productRoutes);
// Product Management Engine (2026-10-31) — vendor product posting/management
// + Super Admin marketplace product moderation (extends /products + /catalog).
router.use('/vendor-products', vendorProductRoutes);
router.use('/admin-products', adminProductRoutes);
router.use('/subscriptions', subscriptionRoutes);
router.use('/reviews', reviewRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/affiliate', affiliateRoutes);
router.use('/events', eventRoutes);
router.use('/notifications', notificationRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/ab-tests', abTestRoutes);
router.use('/payments', paymentRoutes);
router.use('/chat', chatRoutes);
router.use('/livestreams', livestreamRoutes);
// Marketplace Applause — Live Clap-to-Engage (live streams, product showcase
// sessions and product pages). Engagement only: no wallet, ledger or payout
// surface is reachable from this router.
router.use('/applause', applauseRoutes);
router.use('/shipments', shipmentRoutes);
router.use('/commissions', commissionRoutes);
router.use('/security', securityRoutes);
router.use('/search', searchRoutes);
// Session 40 — professional services discovery (grounded search + booking)
router.use('/professional-services', professionalServiceRoutes);
router.use('/private-security', privateSecurityRoutes);

// Session 4 routes — storefront + vendor store settings
router.use('/storefront', storefrontRoutes);
router.use('/store', storeRoutes);

// Session 5 routes — food vendor system + community forum
router.use('/food', foodRoutes);
router.use('/forum', forumRoutes);

// Session 6 routes — admin & vendor tools
router.use('/feature-flags', featureFlagRoutes);
// Platform Feature Control System — Super Admin global feature control (one centralized service)
router.use('/admin/features', platformFeatureControlRoutes);
router.use('/coupons', couponRoutes);
router.use('/flash-sales', flashSaleRoutes);
// Session 37 — Auction Module (bidding, winners, buyer/vendor dashboards)
router.use('/auctions', auctionRoutes);
router.use('/admin/auctions', auctionAdminRoutes);
router.use('/automotive', automotiveRoutes);
router.use('/admin/automotive', automotiveAdminRoutes);
router.use('/mobility', mobilityRoutes);
router.use('/admin/mobility', mobilityAdminRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/admin/suppliers', supplierAdminRoutes);
router.use('/admin/homepage-builder', homepageBuilderRoutes);
router.use('/monetization', monetizationRoutes);
router.use('/loyalty', loyaltyRoutes);
// Session 7 routes — governance, content, compliance
router.use('/legal', legalRoutes);
router.use('/blog', blogRoutes);
router.use('/disputes', disputeRoutes);
router.use('/vendor-sla', vendorSlaRoutes);
router.use('/campaigns', campaignRoutes);
router.use('/newsletters', newsletterRoutes);
// Session 8 batch 1 routes — marketplace extensions
router.use('/show-love', showLoveRoutes);
router.use('/bundles', bundleRoutes);
router.use('/refunds', refundRoutes);
router.use('/pages', pageBuilderRoutes);
// Session 8 batch 2 — Nigerian Service Module
router.use('/ng', nigerianServiceRoutes);
router.use('/sms', smsRoutes);
router.use('/sms-api', smsDeveloperRoutes);
router.use('/ng/flights', flightBookingRoutes);
// Supplier-backed flight booking platform (domestic + international).
router.use('/flights', flightRoutes);
router.use('/tripgic', tripgicRoutes);
router.use('/smm', smmPanelRoutes);
router.use('/builder', visualBuilderRoutes);
router.use('/voice', voiceCallRoutes);
// Session 9 — Creator economy
router.use('/creator', creatorRoutes);
router.use('/licensing', licensingRoutes);
// Session 10 — Vendor Location Control Module
router.use('/locations', locationRoutes);
// Session 13 — Enterprise AI, Security & Communication
router.use('/security-comm', securityCommRoutes);
router.use('/ai-soc', aiSOCRoutes);
router.use('/seo-intelligence', seoIntelligenceRoutes);
// Session 14 — Unified Commerce Product Engine (Enterprise Catalog + 12 product types)
router.use('/unified-products', unifiedProductRoutes);
router.use('/catalog', catalogRoutes);
router.use('/courses', courseRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/communities', communityRoutes);
router.use('/installments', installmentRoutes);
router.use('/stream-products', streamRoutes);
// Session 15 — Enterprise Commerce Intelligence & Ecosystem (Steps 130–143)
router.use('/promotions', promotionRoutes);
router.use('/recommendations', aiRecommendationRoutes);
router.use('/returns', returnRequestRoutes);
router.use('/vendor-success', vendorSuccessRoutes);
router.use('/ai-agent', aiAgentRoutes);
router.use('/bi', biReportingRoutes);
router.use('/omnichannel', omnichannelRoutes);
router.use('/cms', cmsRoutes);
router.use('/localization', localizationRoutes);
router.use('/subscription-commerce', subscriptionCommerceRoutes);
router.use('/fulfillment', warehouseRoutes);
// WMPC Omnichannel POS & Retail — one central inventory for online + physical.
router.use('/retail', retailRoutes);
router.use('/pos', posRoutes);
router.use('/admin/retail', adminRetailRoutes);
router.use('/b2b', b2bRoutes);
router.use('/workflows', workflowRoutes);
router.use('/developer', developerPlatformRoutes);
// Session 16 — Enterprise Platform Services (Steps 144–153)
router.use('/erp', erpIntegrationRoutes);
router.use('/crm', customer360Routes);
router.use('/data-governance', dataGovernanceRoutes);
router.use('/backup', backupRecoveryRoutes);
router.use('/notification-center', notificationCenterRoutes);
router.use('/feature-management', featureManagementRoutes);
router.use('/enterprise', enterprisePlatformRoutes);
// Session 17 — Ecosystem & Extensibility (Steps 154–160) + Global Branding Footer (v4.8)
router.use('/app-store', appStoreRoutes);
router.use('/themes', themeStudioRoutes);
router.use('/marketplaces', marketplaceFederationRoutes);
router.use('/tenants', saasTenantRoutes);
router.use('/business-rules', businessRuleRoutes);
router.use('/knowledge-graph', knowledgeGraphRoutes);
router.use('/digital-twin', digitalTwinRoutes);
router.use('/ecosystem', ecosystemRoutes);
// Session 18 — Operations, Governance & Global Commerce (Steps 161–170)
router.use('/tax', taxIntelligenceRoutes);
router.use('/financial-crime', financialCrimeRoutes);
router.use('/supply-chain', supplyChainRoutes);
router.use('/logistics', logisticsNetworkRoutes);
router.use('/government', governmentEditionRoutes);
router.use('/government-services/provider', governmentProviderRoutes);
router.use('/government-services', governmentCatalogueRoutes);
router.use('/learning', learningPlatformRoutes);
router.use('/community-platform', communityPlatformRoutes);
router.use('/data-platform', dataPlatformRoutes);
router.use('/integration-gateway', integrationGatewayRoutes);
router.use('/procurement', procurementRoutes);
// Session 19 — Platform Intelligence, Governance & Experience (Steps 171–180)
router.use('/search-intelligence', searchIntelligenceRoutes);
router.use('/consent-center', consentPrivacyRoutes);
router.use('/calendar', schedulingCalendarRoutes);
router.use('/forms-builder', formsBuilderRoutes);
router.use('/secrets', secretsKeyManagementRoutes);
// Super Admin dashboard — Configuration section (all outbound APIs + platform settings)
router.use('/super-admin', superAdminConfigurationRoutes);
router.use('/finops', finOpsRoutes);
router.use('/identity-verification', identityVerificationRoutes);
router.use('/trust-reputation', trustReputationRoutes);
router.use('/experiments', experimentationRoutes);
router.use('/governance-repository', governanceRepositoryRoutes);
// Session 20 — Commerce OS & Enterprise Intelligence (Steps 181–190)
router.use('/ai-agents', aiAgentOsRoutes);
// 2026-10-17 — governed AI workforce orchestration (admin)
router.use('/ai-workforce', aiWorkforceRoutes);
router.use('/digital-identity', digitalIdentityRoutes);
router.use('/enterprise-assets', enterpriseAssetRoutes);
router.use('/contracts-clm', contractLifecycleRoutes);
router.use('/master-data', masterDataRoutes);
router.use('/policies', policyManagementRoutes);
router.use('/content-intelligence', contentIntelligenceRoutes);
router.use('/collaboration', collaborationRoutes);
router.use('/edge', edgeOfflineRoutes);
router.use('/command-center', commandCenterRoutes);
// Session 21 — Parts XVII–XXII (Steps 201–290 excluding gaps)
router.use('/engineering-blueprint', engineeringBlueprintRoutes);
router.use('/low-code', lowCodeRoutes);
router.use('/integration-marketplace', integrationMarketplaceRoutes);
router.use('/digital-twin-platform', digitalTwinPlatformRoutes);
router.use('/simulation', businessSimulationRoutes);
router.use('/innovation-lab', innovationLabRoutes);
router.use('/partners', partnerEcosystemRoutes);
router.use('/agent-marketplace', aiAgentMarketplaceRoutes);
router.use('/organizations', organizationBuilderRoutes);
router.use('/learning-kb', knowledgeLearningRoutes);
router.use('/marketplace-governance', marketplaceGovernanceRoutes);
router.use('/data-mesh', dataMeshRoutes);
router.use('/reliability', reliabilityPlatformRoutes);
router.use('/accessibility', accessibilityFrameworkRoutes);
router.use('/accessibility-compliance', accessibilityComplianceRoutes);
router.use('/i18n', i18nPlatformRoutes);
router.use('/esg', esgIntelligenceRoutes);
router.use('/decision-management', decisionManagementRoutes);
router.use('/documentation', documentationArchitectureRoutes);
router.use('/ai-commerce-assistant', commerceAssistantRoutes);
router.use('/products', productDiscoveryRoutes);
router.use('/discovery', discoveryAdminRoutes);
// Session 40 — platform AI assistant (read / recommend / prepare / execute / escalate)
router.use('/ai/assistant', aiAssistantRoutes);
router.use('/certifications', certificationFrameworkRoutes);
router.use('/maturity', maturityModelRoutes);
router.use('/governance-charter', governanceCharterRoutes);
router.use('/gift-cards/admin', giftCardAdminRoutes);
router.use('/gift-cards/admin/merchant-network', giftCardMerchantNetworkAdminRoutes);
router.use('/gift-cards/payments', giftCardMerchantPaymentsRoutes);
router.use('/gift-card-trading', giftCardTradingRoutes);
// WINDELS Barcode & Label Studio (barcodes, QR, labels, shipping, bulk).
router.use('/barcode-studio', barcodeStudioRoutes);
// WMPC Gift Card store (consumer catalogue, purchase, delivery, secure reveal).
// Mounted before the developer API and platform routers: its own literal paths
// (/catalogue, /mine, /store/admin/*) never collide with their `:id` routes.
router.use('/gift-cards/store', giftCardStoreRoutes);
// Gift Card Public API (external developers, API-key auth) mounts FIRST at
// /gift-cards so API-key traffic never trips the platform router's blanket
// authenticate; literal paths never collide (:id is numeric-constrained).
router.use('/gift-cards', giftCardPublicApiRoutes);
router.use('/gift-cards', giftCardPlatformRoutes);
// Developer identity + credential lifecycle (/developers/me, key rotation).
router.use('/developers', developerApiRoutes);
// Super Admin — API program management (apps, credentials, quotas, audit).
router.use('/developer/admin', giftCardApiAdminRoutes);
// Session 22 — Part XVIII: Enterprise Delivery Framework & Reference Implementation (Steps 221–240)
router.use('/delivery-framework', deliveryFrameworkRoutes);
router.use('/reserved-standards', futureReadyStandardsRoutes);
router.use('/global-readiness', globalReadinessRoutes);
// Session 26 — External Gift Card Payment Integration & Settlement Platform (v4.8 Step 290 expansion)
router.use('/external-gift-card-payments', externalGiftCardPaymentRoutes);
router.use('/external-gift-cards', externalGiftCardMarketplaceRoutes);
// Session 27 — 200 AI Customer Care Agent Workforce & Visual Product Recommendation System (v4.8 Step 181)
router.use('/customer-care', customerCareWorkforceRoutes);
// Session 28 — Unified Commerce Product Engine (Step 129 / v4.9)
router.use('/commerce-engine', unifiedCommerceEngineRoutes);
// Session 36 — Product Commerce Type Engine (Module 1): type discovery,
// schema, validation, typed-create + SuperAdmin availability control
router.use('/product-types', productTypeEngineRoutes);
// Session 29 — AI Revenue Guardian Module
router.use('/revenue-guardian', revenueGuardianRoutes);
// Session 30 — Multi-Provider Payment Gateways & Geo-Billing Engine (+ S32 execution wiring)
// S32 execution router mounts FIRST: its public provider-webhook route must run
// before the Session 30 router's blanket authenticate middleware.
router.use('/payment-intent-engine', paymentExecutionRoutes);
router.use('/payment-intent-engine', paymentIntentEngineRoutes);
// Session 31 — Automatic Vendor Settlement & Bank Transfer Engine
router.use('/vendor-settlements', vendorSettlementRoutes);
// Session 38 — Automatic Vendor Payout (extends the same settlement engine:
// policy-driven triggers, durable worker, verified provider submission)
router.use('/vendor-payouts', vendorPayoutRoutes);
// Vendor Invoicing — vendor create/issue/track, customer view/pay, secure public link
router.use(invoiceRoutes);
// Session 32 — Financial Event Bus (Revenue Guardian ↔ Payment Intent ↔ Vendor Settlement)
router.use('/financial-events', financialEventsRoutes);
// Session 33 — WMPC WhatsApp Commerce Channel (a channel into the SAME WMPC)
router.use('/whatsapp', whatsAppRoutes);
// Session 40 — Security, Customer Identification, Administrator Access &
// Payout Protection. Customer routes are owner-scoped; review-center routes are
// capability-gated (see middleware/security.middleware.ts).
router.use('/account-security', accountSecurityRoutes);
router.use('/security-review', securityReviewRoutes);
// Session 35 — WMPC Telegram Commerce Channel (a channel into the SAME WMPC)
// Spec path: /api/v1/integrations/telegram/* plus /api/v1/telegram/* parity alias
router.use('/integrations/telegram', telegramRoutes);
router.use('/telegram', telegramRoutes);
// Session 34 — WMPC WINDELS AI OS Integration Gateway (M2M)
router.use('/integrations/windels', windelsRoutes);
// Pharmacy & Healthcare. Mounted before the generic product/cart routers so
// its literal `/prescriptions`, `/orders` and `/admin` sub-paths are never
// swallowed by a `:id` route elsewhere.
router.use('/pharmacy', pharmacyRoutes);
router.use('/marketplace', marketplaceRfqRoutes);
router.use('/currency', currencyRoutes);
router.use('/observability', observabilityRoutes);
router.use('/operations', operationsRoutes);
// Session 19 — Intelligence, Governance & Experience
router.use('/intelligence', intelligenceRoutes);
// Session 20 — Commerce OS & Enterprise Intelligence
router.use('/commerce-os', commerceOSRoutes);
// Delivery Service (2026-10-29)
router.use('/delivery', deliveryRoutes);
router.use('/vendor/delivery', vendorDeliveryRoutes);
router.use('/admin/delivery', adminDeliveryRoutes);
router.use('/admin/global-logistics', globalLogisticsRoutes);
// Visitor Intelligence — visitor analytics, live visitor map and real-time
// online-user monitoring (public tracking + admin dashboards + Super Admin
// configuration).
router.use('/visitor-intelligence', visitorIntelligenceRoutes);
router.use('/admin/flights', adminFlightRoutes);
// Provider callbacks are mounted outside the authenticated namespace but
// inside /api/v1; the handler verifies the provider HMAC signature itself.
router.use('/webhooks/delivery', deliveryWebhookRoutes);
