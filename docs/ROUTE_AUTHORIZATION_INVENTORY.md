# Route Authorization Inventory (F-03, regenerated 2026-11-05)

Static scan of `backend/src/routes/*.routes.ts` (236 files, 2,276 routes) with mounts resolved from `index.ts`, then manually triaged (see `GLOBAL_LOGISTICS_RELEASE_GATES.md` §F-03). `Pre-guard` = routes registered before the file's first global guard; many are intentional public catalog/auth/webhook endpoints with their own authentication (API keys, HMAC signatures, provider tokens) noted in the gates report. The 27 internal CRUD surfaces remediated in the previous milestone now show an admin guard.

| File | Mount | Routes | Global guard | Pre-guard routes |
|---|---|---|---|---|
| abTest.routes.ts | /ab-tests | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| accessibilityCompliance.routes.ts | /accessibility-compliance | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| accessibilityFramework.routes.ts | /accessibility | 2 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| accountSecurity.routes.ts | /account-security | 11 | authenticate |  |
| admin.routes.ts | /admin | 26 | authenticate |  |
| adminDelivery.routes.ts | /admin/delivery | 29 | authenticate |  |
| adminFlight.routes.ts | /admin/flights | 23 | authenticate |  |
| adminKnowledge.routes.ts | /admin/knowledge | 13 | authenticate |  |
| adminProduct.routes.ts | /admin-products | 14 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| adminRetail.routes.ts | /admin/retail | 9 | authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN' |  |
| adr.routes.ts | /adrs | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| affiliate.routes.ts | /affiliate | 20 | none | GET /eligible-products<br>GET /programs<br>GET /programs/:id<br>GET /r/:code |
| aiAgent.routes.ts | /ai-agent | 9 | none | POST /public/messages |
| aiAgentMarketplace.routes.ts | /agent-marketplace | 5 | authenticate |  |
| aiAgentOs.routes.ts | /ai-agents | 12 | authenticate |  |
| aiAssistant.routes.ts | /ai/assistant | 12 | none | GET /health<br>GET /capabilities<br>POST /public/turn<br>POST /public/multimodal/turn |
| aiAuditLog.routes.ts | /ai-audit-logs | 6 | authenticate |  |
| aiCommunityAssistant.routes.ts | /ai-community-assistants | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| aiLearningAssistant.routes.ts | /ai-learning-assistants | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| aiModelVersion.routes.ts | /ai-model-versions | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| aiRecommendation.routes.ts | /recommendations | 4 | none | GET /frequently-bought/:productId<br>GET /similar/:productId |
| aiSOC.routes.ts | /ai-soc | 20 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| aiTrainingDataset.routes.ts | /ai-training-datasets | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| aiWorkforce.routes.ts | /ai-workforce | 15 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| amlTransactionMonitoring.routes.ts | /aml-monitoring | 7 | authenticate |  |
| analytics.routes.ts | /analytics | 5 | none |  |
| animalMarketplace.routes.ts | /animal-marketplace | 12 | authenticate | GET /listings<br>GET /listings/:productId<br>POST /assistant/search<br>GET /policy |
| announcement.routes.ts | /announcements | 14 | authenticate |  |
| anomalyDetection.routes.ts | /anomaly-detection | 9 | authenticate |  |
| apiGateway.routes.ts | /api-gateways | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| apiKey.routes.ts | /api-keys | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| apiLifecycle.routes.ts | /api-lifecycles | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| apiMarketplace.routes.ts | /api-marketplaces | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| apiMonetization.routes.ts | /api-monetization | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| appPermission.routes.ts | /app-permissions | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| appReview.routes.ts | /app-reviews | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| appStore.routes.ts | /app-store | 5 | authenticate |  |
| appStoreApp.routes.ts | /app-store-apps | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| appStoreVersion.routes.ts | /app-store-versions | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| applause.routes.ts | /applause | 3 | none |  |
| appointment.routes.ts | /appointments | 6 | authenticate |  |
| architectureDecision.routes.ts | /architecture-decisions | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| assessment.routes.ts | /assessments | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| assessmentResult.routes.ts | /assessment-results | 6 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| asset.routes.ts | /assets | 5 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| assetAssignment.routes.ts | /asset-assignments | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| assetAudit.routes.ts | /asset-audits | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| assetDepreciation.routes.ts | /asset-depreciation | 8 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| assetMaintenance.routes.ts | /asset-maintenance | 9 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| attackPrediction.routes.ts | /attack-predictions | 9 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| auction.routes.ts | /auctions | 17 | none | GET /<br>GET /:id/bids |
| auctionAdmin.routes.ts | /admin/auctions | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| auditLog.routes.ts | /audit-logs | 8 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| auth.routes.ts | /auth | 13 | none | POST /register<br>POST /login<br>POST /2fa/verify<br>POST /refresh-token<br>POST /forgot-password<br>POST /reset-password<br>GET /providers<br>GET /oauth/:provider/start<br>GET /oauth/:provider/callback<br>POST /oauth/:provider/callback<br>…+1 more |
| b2b.routes.ts | /b2b | 8 | authenticate |  |
| b2bAccount.routes.ts | /b2b-accounts | 10 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| b2bQuote.routes.ts | /b2b-quotes | 13 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN' |  |
| backupRecovery.routes.ts | /backup | 6 | authenticate |  |
| biReporting.routes.ts | /bi | 7 | authenticate |  |
| blog.routes.ts | /blog | 9 | none | GET /categories<br>GET /posts<br>GET /posts/:slug |
| bundle.routes.ts | /bundles | 2 | none | GET / |
| businessRule.routes.ts | /business-rules | 3 | authenticate |  |
| businessSimulation.routes.ts | /simulation | 4 | authenticate |  |
| campaign.routes.ts | /campaigns | 4 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| catalog.routes.ts | /catalog | 23 | authenticate | GET /brands<br>GET /brands/:id<br>GET /tags<br>GET /tags/trending<br>GET /collections<br>GET /media/:productId<br>GET /pricing/:productId<br>GET /pricing/:productId/final<br>GET /approval/:productId/history |
| certificationFramework.routes.ts | /certifications | 5 | authenticate |  |
| chat.routes.ts | /chat | 11 | authenticate |  |
| cms.routes.ts | /cms | 6 | authenticate | GET /landing-pages<br>GET /faq |
| collaboration.routes.ts | /collaboration | 9 | authenticate |  |
| commandCenter.routes.ts | /command-center | 4 | authenticate |  |
| commerceAssistant.routes.ts | /ai-commerce-assistant | 6 | none |  |
| commerceOS.routes.ts | /commerce-os | 18 | authenticate |  |
| commission.routes.ts | /commissions | 6 | none |  |
| community.routes.ts | /communities | 5 | authenticate |  |
| communityPlatform.routes.ts | /community-platform | 2 | authenticate |  |
| consentPrivacy.routes.ts | /consent-center | 5 | authenticate |  |
| contentIntelligence.routes.ts | /content-intelligence | 7 | authenticate |  |
| contractLifecycle.routes.ts | /contracts-clm | 9 | authenticate |  |
| coupon.routes.ts | /coupons | 3 | authenticate |  |
| course.routes.ts | /courses | 6 | authenticate | GET /:productId/chapters |
| creator.routes.ts | /creator | 13 | authenticate |  |
| currency.routes.ts | /currency | 17 | none | GET /rates<br>GET /convert<br>GET /listing-currencies |
| customer360.routes.ts | /crm | 8 | authenticate |  |
| customerCareWorkforce.routes.ts | /customer-care | 14 | authenticate |  |
| dataGovernance.routes.ts | /data-governance | 4 | authenticate |  |
| dataMesh.routes.ts | /data-mesh | 4 | authenticate |  |
| dataPlatform.routes.ts | /data-platform | 2 | authenticate |  |
| decisionManagement.routes.ts | /decision-management | 4 | authenticate |  |
| delivery.routes.ts | /delivery | 19 | authenticate | GET /track/:trackingNumber<br>GET /pickup-points |
| deliveryFramework.routes.ts | /delivery-framework | 11 | authenticate |  |
| deliveryWebhook.routes.ts | /webhooks/delivery | 1 | none | POST /:providerCode |
| developerPlatform.routes.ts | /developer | 10 | authenticate |  |
| developers.routes.ts | /developers | 4 | none | GET /me |
| digitalIdentity.routes.ts | /digital-identity | 7 | authenticate |  |
| digitalTwin.routes.ts | /digital-twin | 5 | authenticate |  |
| digitalTwinPlatform.routes.ts | /digital-twin-platform | 5 | authenticate |  |
| discoveryAdmin.routes.ts | /discovery | 1 | none |  |
| dispute.routes.ts | /disputes | 3 | authenticate |  |
| documentationArchitecture.routes.ts | /documentation | 4 | authenticate |  |
| ecosystem.routes.ts | /ecosystem | 11 | authenticate | GET /apps<br>GET /themes<br>GET /rules<br>GET /tenants |
| edgeOffline.routes.ts | /edge | 8 | authenticate |  |
| engineeringBlueprint.routes.ts | /engineering-blueprint | 2 | authenticate |  |
| enterpriseAsset.routes.ts | /enterprise-assets | 7 | authenticate |  |
| enterprisePlatform.routes.ts | /enterprise | 20 | authenticate | GET /ai-models |
| erpIntegration.routes.ts | /erp | 6 | authenticate |  |
| escrow.routes.ts | /escrow | 0 | authenticate |  |
| esgIntelligence.routes.ts | /esg | 6 | authenticate |  |
| event.routes.ts | /events | 15 | none | GET /<br>GET /:id |
| experimentation.routes.ts | /experiments | 5 | authenticate |  |
| externalGiftCardMarketplace.routes.ts | /external-gift-cards | 19 | none | GET /catalog<br>GET /brands<br>GET /facets<br>GET /products/:id/quote<br>GET /products/:id<br>POST /webhooks/:provider |
| externalGiftCardPayment.routes.ts | /external-gift-card-payments | 20 | authenticate |  |
| featureFlag.routes.ts | /feature-flags | 4 | none | GET / |
| featureManagement.routes.ts | /feature-management | 8 | authenticate |  |
| finOps.routes.ts | /finops | 4 | authenticate |  |
| financialCrime.routes.ts | /financial-crime | 3 | authenticate |  |
| financialEvents.routes.ts | /financial-events | 5 | authenticate |  |
| flashSale.routes.ts | /flash-sales | 3 | none | GET / |
| flight.routes.ts | /flights | 14 | authenticate | GET /airports<br>GET /airlines<br>GET /airlines/:airlineCode/coverage<br>POST /search<br>GET /offers/:offerRef |
| flightBooking.routes.ts | /ng/flights | 9 | authenticate | GET /search<br>GET /airlines |
| food.routes.ts | /food | 10 | authenticate, requireRoles('VENDOR', 'SUPER_ADMIN' | GET /vendors<br>GET /vendors/:vendorId/menu<br>GET /vendors/:vendorId/profile |
| formsBuilder.routes.ts | /forms-builder | 3 | authenticate |  |
| forum.routes.ts | /forum | 7 | none | GET /categories<br>GET /topics<br>GET /topics/:id<br>GET /topics/:topicId/posts |
| fraud.routes.ts | /fraud | 0 | authenticate |  |
| futureReadyStandards.routes.ts | /reserved-standards | 4 | authenticate |  |
| giftCardAdmin.routes.ts | /gift-cards/admin | 29 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| giftCardApiAdmin.routes.ts | /developer/admin | 7 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| giftCardMerchantNetworkAdmin.routes.ts | /gift-cards/admin/merchant-network | 10 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
| giftCardMerchantPayments.routes.ts | /gift-cards/payments | 9 | giftCardMerchantAuthMiddleware |  |
| giftCardPlatform.routes.ts | /gift-cards | 45 | authenticate |  |
| giftCardPublicApi.routes.ts | /gift-cards | 9 | none | POST /<br>GET /transactions<br>POST /validate<br>POST /redeem<br>POST /redemptions/:reference/reverse<br>POST /sandbox/test-cards<br>GET /:id<br>GET /:id/balance<br>POST /:id/cancel |
| giftCardStore.routes.ts | /gift-cards/store | 40 | '/admin', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' | GET /themes<br>GET /designs/:id/front.png<br>GET /designs/:id/back.png<br>GET /verify/:reference<br>POST /verify<br>POST /webhooks/payment |
| giftCardTrading.routes.ts | /gift-card-trading | 12 | authenticate | POST /webhooks/providers/:provider<br>POST /webhooks/payouts/:gateway |
| globalLogistics.routes.ts | /admin/global-logistics | 7 | authenticate, requireRoles('LOGISTICS_COUNTRY_ADMIN', 'SUPER_ADMIN' |  |
| globalReadiness.routes.ts | /global-readiness | 2 | authenticate |  |
| governanceCharter.routes.ts | /governance-charter | 4 | authenticate |  |
| governanceRepository.routes.ts | /governance-repository | 12 | authenticate |  |
| governmentEdition.routes.ts | /government | 2 | authenticate |  |
| i18nPlatform.routes.ts | /i18n | 4 | authenticate |  |
| identityVerification.routes.ts | /identity-verification | 5 | authenticate |  |
| innovationLab.routes.ts | /innovation-lab | 5 | authenticate |  |
| installment.routes.ts | /installments | 4 | authenticate |  |
| integrationGateway.routes.ts | /integration-gateway | 2 | authenticate |  |
| integrationMarketplace.routes.ts | /integration-marketplace | 4 | authenticate |  |
| intelligence.routes.ts | /intelligence | 9 | authenticate |  |
| invoice.routes.ts | ? | 16 | none | GET /public/invoices/:token<br>GET /public/invoices/:token/pdf |
| knowledgeGraph.routes.ts | /knowledge-graph | 4 | authenticate |  |
| knowledgeLearning.routes.ts | /learning-kb | 5 | authenticate |  |
| learningPlatform.routes.ts | /learning | 2 | authenticate |  |
| legal.routes.ts | /legal | 11 | authenticate | GET /documents<br>GET /documents/:type |
| livestream.routes.ts | /livestreams | 11 | none | GET /<br>GET /:id<br>POST /:id/view |
| localization.routes.ts | /localization | 7 | authenticate | GET /languages<br>GET /currencies<br>GET /fx/convert<br>GET /holidays<br>GET /restrictions/:country/:type |
| location.routes.ts | /locations | 18 | authenticate | GET /countries<br>GET /countries/:countryId/states<br>GET /states/:stateId/cities<br>GET /search<br>GET /detect<br>GET /geo/status<br>GET /resolve<br>GET /reverse |
| logisticsNetwork.routes.ts | /logistics | 3 | authenticate |  |
| lowCode.routes.ts | /low-code | 5 | authenticate |  |
| loyalty.routes.ts | /loyalty | 3 | authenticate |  |
| marketplaceFederation.routes.ts | /marketplaces | 3 | authenticate |  |
| marketplaceGovernance.routes.ts | /marketplace-governance | 3 | authenticate |  |
| marketplaceRfq.routes.ts | /marketplace | 8 | none |  |
| masterData.routes.ts | /master-data | 7 | authenticate |  |
| maturityModel.routes.ts | /maturity | 4 | authenticate |  |
| monetization.routes.ts | /monetization | 15 | none | GET /banners<br>GET /featured<br>GET /promotions |
| newsletter.routes.ts | /newsletters | 10 | authenticate |  |
| nigerianService.routes.ts | /ng | 53 | authenticate | GET /services<br>POST /services/quote<br>POST /webhooks/:provider |
| notification.routes.ts | /notifications | 10 | authenticate |  |
| notificationCenter.routes.ts | /notification-center | 6 | authenticate |  |
| observability.routes.ts | /observability | 6 | authenticate | GET /metrics |
| omnichannel.routes.ts | /omnichannel | 5 | authenticate |  |
| operations.routes.ts | /operations | 13 | authenticate |  |
| order.routes.ts | /orders | 3 | authenticate |  |
| organizationBuilder.routes.ts | /organizations | 5 | authenticate |  |
| pageBuilder.routes.ts | /pages | 5 | none | GET /<br>GET /:slug |
| partnerEcosystem.routes.ts | /partners | 4 | authenticate |  |
| payment.routes.ts | /payments | 4 | none | GET /gateways |
| paymentExecution.routes.ts | /payment-intent-engine | 4 | authenticate |  |
| paymentIntentEngine.routes.ts | /payment-intent-engine | 25 | authenticate |  |
| pharmacy.routes.ts | /pharmacy | 68 | none | GET /<br>GET /availability<br>GET /prescription-requirements<br>GET /providers<br>GET /providers/:slug<br>GET /medicines<br>GET /medicines/:productId<br>GET /services<br>GET /education<br>GET /education/:slug<br>…+4 more |
| platformFeatureControl.routes.ts | /admin/features | 13 | authenticate |  |
| policyManagement.routes.ts | /policies | 9 | authenticate |  |
| pos.routes.ts | /pos | 22 | authenticate |  |
| privateSecurity.routes.ts | /private-security | 39 | authenticate | GET /catalog<br>GET /providers<br>GET /providers/:vendorId<br>GET /listings |
| procurement.routes.ts | /procurement | 12 | authenticate |  |
| product.routes.ts | /products | 14 | none | GET /categories |
| productDiscovery.routes.ts | /products | 2 | none |  |
| productTypeEngine.routes.ts | /product-types | 6 | none |  |
| professionalService.routes.ts | /professional-services | 11 | none | GET /listings/:id/availability |
| promotion.routes.ts | /promotions | 5 | authenticate | GET / |
| realtime.routes.ts | /realtime | 1 | none |  |
| refund.routes.ts | /refunds | 4 | authenticate |  |
| reliabilityPlatform.routes.ts | /reliability | 4 | authenticate |  |
| retail.routes.ts | /retail | 37 | authenticate |  |
| returnRequest.routes.ts | /returns | 5 | authenticate |  |
| revenueGuardian.routes.ts | /revenue-guardian | 27 | authenticate |  |
| review.routes.ts | /reviews | 9 | none | GET /product/:productId |
| saasTenant.routes.ts | /tenants | 4 | authenticate |  |
| schedulingCalendar.routes.ts | /calendar | 7 | authenticate |  |
| search.routes.ts | /search | 19 | none | GET /capabilities<br>GET /autocomplete<br>GET /trending<br>GET /barcode/validate |
| searchIntelligence.routes.ts | /search-intelligence | 6 | authenticate |  |
| secretsKeyManagement.routes.ts | /secrets | 8 | authenticate |  |
| security.routes.ts | /security | 8 | authenticate |  |
| securityComm.routes.ts | /security-comm | 12 | authenticate |  |
| securityReview.routes.ts | /security-review | 17 | authenticate |  |
| seoIntelligence.routes.ts | /seo-intelligence | 7 | none | GET /products/:productId<br>GET /sitemap |
| shipment.routes.ts | /shipments | 9 | none | GET /track/:trackingNumber |
| showLove.routes.ts | /show-love | 6 | authenticate |  |
| smmPanel.routes.ts | /smm | 31 | authenticate | GET /services<br>POST /services/quote |
| smmReseller.routes.ts | ? | 2 | none | POST /<br>GET / |
| sms.routes.ts | ? | 0 | none |  |
| store.routes.ts | /store | 4 | authenticate, requireRoles('VENDOR', 'SUPER_ADMIN' |  |
| storefront.routes.ts | /storefront | 13 | none | GET /homepage<br>GET /homepages |
| stream.routes.ts | /stream-products | 4 | authenticate | GET /:productId/sessions |
| subscription.routes.ts | /subscriptions | 13 | none | GET /plans |
| subscriptionCommerce.routes.ts | /subscription-commerce | 4 | authenticate |  |
| superAdminConfiguration.routes.ts | /super-admin | 21 | authenticate |  |
| supplyChain.routes.ts | /supply-chain | 2 | authenticate |  |
| taxIntelligence.routes.ts | /tax | 3 | authenticate |  |
| telegram.routes.ts | /telegram | 12 | authenticate | POST /mini-app/session |
| themeStudio.routes.ts | /themes | 4 | authenticate |  |
| tripgic.routes.ts | /tripgic | 1 | none | GET /services |
| trustReputation.routes.ts | /trust-reputation | 5 | authenticate |  |
| unifiedCommerceEngine.routes.ts | /commerce-engine | 7 | authenticate |  |
| unifiedProduct.routes.ts | /unified-products | 11 | authenticate | GET /:id |
| user.routes.ts | /users | 3 | none |  |
| vendorDelivery.routes.ts | /vendor/delivery | 19 | authenticate, requireRoles('VENDOR' |  |
| vendorPayout.routes.ts | /vendor-payouts | 21 | // `authenticate)` requires a real session. |  |
| vendorProduct.routes.ts | /vendor-products | 49 | authenticate |  |
| vendorSettlement.routes.ts | /vendor-settlements | 23 | authenticate |  |
| vendorSla.routes.ts | /vendor-sla | 3 | authenticate, requireRoles('VENDOR', 'ADMIN', 'SUPER_ADMIN' |  |
| vendorSuccess.routes.ts | /vendor-success | 5 | authenticate |  |
| visualBuilder.routes.ts | /builder | 37 | authenticate | POST /newsletter/subscribe |
| voiceCall.routes.ts | /voice | 9 | authenticate |  |
| wallet.routes.ts | /wallet | 5 | authenticate |  |
| warehouse.routes.ts | /fulfillment | 7 | authenticate, requireRoles('VENDOR', 'SUPER_ADMIN' |  |
| whatsApp.routes.ts | /whatsapp | 8 | authenticate | GET /webhook<br>POST /webhook |
| windels.routes.ts | /integrations/windels | 32 | none | POST /auth/token<br>GET /catalog/search<br>GET /catalog/products/:id<br>GET /catalog/products/:id/inventory<br>GET /cart<br>POST /cart/items<br>PATCH /cart/items/:productId<br>DELETE /cart/items/:productId<br>DELETE /cart<br>POST /checkout<br>…+17 more |
| wishlist.routes.ts | /wishlist | 12 | authenticate | GET /shared/:token |
| workflow.routes.ts | /workflows | 3 | authenticate, requireRoles('ADMIN', 'SUPER_ADMIN' |  |
