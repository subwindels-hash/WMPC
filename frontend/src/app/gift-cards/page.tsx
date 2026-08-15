'use client';
import GiftCardPlatformManager from '@/components/giftCardPlatform/GiftCardPlatformManager';
import GiftCardWalletRedemptionPanel from '@/components/giftCardPlatform/GiftCardWalletRedemptionPanel';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Gift Card Platform</h1>
      <p className="text-xs text-gray-500">Steps 281–290 (Part XXII, v4.6 + v4.8 Step 290 expansion) — generation, secure issuance/lifecycle, marketplace & distribution, wallet integration, vendor/corporate management, security/fraud/compliance, redemption & payment integration, AI gift-card intelligence, analytics & reporting, API & ecosystem integration (external gift card payments: merchant onboarding, sandbox/production, webhooks HMAC, settlement via Wallet/Ledger). Complements — not duplicates — the existing Wallet (Steps 8–9), Escrow, Coupon/Loyalty. Pure cardLifecycle, redemptionBalance, aiRecommendAmount, analyticsSummary, settlementViaLedger, webhookVerify.</p>
      <GiftCardWalletRedemptionPanel />
      <GiftCardPlatformManager />
    </div>
  );
}
