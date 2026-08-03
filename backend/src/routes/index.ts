import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { userRoutes } from './user.routes.js';
import { adminRoutes } from './admin.routes.js';
import { orderRoutes } from './order.routes.js';
import { escrowRoutes } from './escrow.routes.js';
import { walletRoutes } from './wallet.routes.js';
import { fraudRoutes } from './fraud.routes.js';
import { productRoutes } from './product.routes.js';
import { subscriptionRoutes } from './subscription.routes.js';
import { reviewRoutes } from './review.routes.js';
import { wishlistRoutes } from './wishlist.routes.js';
import { affiliateRoutes } from './affiliate.routes.js';
import { eventRoutes } from './event.routes.js';
import { notificationRoutes } from './notification.routes.js';
import { analyticsRoutes } from './analytics.routes.js';
import { paymentRoutes } from './payment.routes.js';
import { chatRoutes } from './chat.routes.js';
import { livestreamRoutes } from './livestream.routes.js';
import { shipmentRoutes } from './shipment.routes.js';
import { commissionRoutes } from './commission.routes.js';
import { securityRoutes } from './security.routes.js';
import { searchRoutes } from './search.routes.js';
import { storefrontRoutes } from './storefront.routes.js';
import { storeRoutes } from './store.routes.js';
import { foodRoutes } from './food.routes.js';
import { forumRoutes } from './forum.routes.js';
import { featureFlagRoutes } from './featureFlag.routes.js';
import { couponRoutes } from './coupon.routes.js';
import { flashSaleRoutes } from './flashSale.routes.js';
import { monetizationRoutes } from './monetization.routes.js';
import { loyaltyRoutes } from './loyalty.routes.js';
import { legalRoutes } from './legal.routes.js';
import { blogRoutes } from './blog.routes.js';
import { disputeRoutes } from './dispute.routes.js';
import { vendorSlaRoutes } from './vendorSla.routes.js';
import { campaignRoutes } from './campaign.routes.js';
import { showLoveRoutes } from './showLove.routes.js';
import { bundleRoutes } from './bundle.routes.js';
import { refundRoutes } from './refund.routes.js';
import { pageBuilderRoutes } from './pageBuilder.routes.js';
import { nigerianServiceRoutes } from './nigerianService.routes.js';
import { creatorRoutes } from './creator.routes.js';
import { locationRoutes } from './location.routes.js';
import { securityCommRoutes } from './securityComm.routes.js';
import { aiSOCRoutes } from './aiSOC.routes.js';
import { seoIntelligenceRoutes } from './seoIntelligence.routes.js';
import { unifiedProductRoutes } from './unifiedProduct.routes.js';
import { warehouseRoutes } from './warehouse.routes.js';
import { b2bRoutes } from './b2b.routes.js';
import { workflowRoutes } from './workflow.routes.js';
import { developerPlatformRoutes } from './developerPlatform.routes.js';
import { enterprisePlatformRoutes } from './enterprisePlatform.routes.js';
import { ecosystemRoutes } from './ecosystem.routes.js';
import { operationsRoutes } from './operations.routes.js';
import { intelligenceRoutes } from './intelligence.routes.js';
import { commerceOSRoutes } from './commerceOS.routes.js';

export const router = Router();

// API v1 routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/admin', adminRoutes);
router.use('/orders', orderRoutes);
router.use('/escrow', escrowRoutes);
router.use('/wallet', walletRoutes);
router.use('/fraud', fraudRoutes);

// Session 3 routes
router.use('/products', productRoutes);
router.use('/subscriptions', subscriptionRoutes);
router.use('/reviews', reviewRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/affiliate', affiliateRoutes);
router.use('/events', eventRoutes);
router.use('/notifications', notificationRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/payments', paymentRoutes);
router.use('/chat', chatRoutes);
router.use('/livestreams', livestreamRoutes);
router.use('/shipments', shipmentRoutes);
router.use('/commissions', commissionRoutes);
router.use('/security', securityRoutes);
router.use('/search', searchRoutes);

// Session 4 routes — storefront + vendor store settings
router.use('/storefront', storefrontRoutes);
router.use('/store', storeRoutes);

// Session 5 routes — food vendor system + community forum
router.use('/food', foodRoutes);
router.use('/forum', forumRoutes);

// Session 6 routes — admin & vendor tools
router.use('/feature-flags', featureFlagRoutes);
router.use('/coupons', couponRoutes);
router.use('/flash-sales', flashSaleRoutes);
router.use('/monetization', monetizationRoutes);
router.use('/loyalty', loyaltyRoutes);
// Session 7 routes — governance, content, compliance
router.use('/legal', legalRoutes);
router.use('/blog', blogRoutes);
router.use('/disputes', disputeRoutes);
router.use('/vendor-sla', vendorSlaRoutes);
router.use('/campaigns', campaignRoutes);
// Session 8 batch 1 routes — marketplace extensions
router.use('/show-love', showLoveRoutes);
router.use('/bundles', bundleRoutes);
router.use('/refunds', refundRoutes);
router.use('/pages', pageBuilderRoutes);
// Session 8 batch 2 — Nigerian Service Module
router.use('/ng', nigerianServiceRoutes);
// Session 9 — Creator economy
router.use('/creator', creatorRoutes);
// Session 10 — Vendor Location Control Module
router.use('/locations', locationRoutes);
// Session 13 — Enterprise AI, Security & Communication
router.use('/security-comm', securityCommRoutes);
router.use('/ai-soc', aiSOCRoutes);
router.use('/seo-intelligence', seoIntelligenceRoutes);
// Session 14 — Unified Commerce Product Engine
router.use('/unified-products', unifiedProductRoutes);
// Session 15 — Enterprise Commerce Intelligence & Ecosystem
router.use('/fulfillment', warehouseRoutes);
router.use('/b2b', b2bRoutes);
router.use('/workflows', workflowRoutes);
router.use('/developer', developerPlatformRoutes);
// Session 16 — Enterprise Platform Services
router.use('/enterprise', enterprisePlatformRoutes);
// Session 17 — Ecosystem & Extensibility
router.use('/ecosystem', ecosystemRoutes);
// Session 18 — Operations, Governance & Global Commerce
router.use('/operations', operationsRoutes);
// Session 19 — Intelligence, Governance & Experience
router.use('/intelligence', intelligenceRoutes);
// Session 20 — Commerce OS & Enterprise Intelligence
router.use('/commerce-os', commerceOSRoutes);
