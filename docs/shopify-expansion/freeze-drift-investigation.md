# Feature-freeze drift investigation

Baseline examined: `145699e86034d37b013fc0e1bc42c508f9d35b2c`. `npm run freeze:check` fails with 906 models vs 904 and 544 services vs 539. This investigation does not authorize a baseline change or establish whether the underlying changes were approved.

After deepening local history, the last change to the freeze baseline is `99578e6dcda90b9be6d88dd5a6d2ce8f1ba34ae7`. Its file contains a prior re-pin with owner sign-off explicitly pending. Comparing the trees at that commit and this branch base identifies the precise net additions:

| Metric | Addition | Originating commit |
|---|---|---|
| Model | `VendorPayoutAccount` in `backend/prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma` | `00f94952683b9b05a58f2c071913b1e8302fcf5e` |
| Model | `PayoutAccountChangeVerification` in `backend/prisma/domains/15_security_healthcare_regulated_invoicing.prisma` | `00f94952683b9b05a58f2c071913b1e8302fcf5e` |
| Service file | `backend/src/services/commercialEligibility.ts` | `1af2ca642e130c384f25105375b36aca36576e1d` |
| Service file | `backend/src/services/externalGiftCardProviders.ts` | `1af2ca642e130c384f25105375b36aca36576e1d` |
| Service file | `backend/src/services/giftCardTrading/commercialApproval.ts` | `1af2ca642e130c384f25105375b36aca36576e1d` |
| Service file | `backend/src/services/identitySecurity/payoutAccountChange.service.ts` | `00f94952683b9b05a58f2c071913b1e8302fcf5e` |
| Service file | `backend/src/services/vendorAccount.service.ts` | `00f94952683b9b05a58f2c071913b1e8302fcf5e` |

These commits were on different lines of history: the gift-card commit is not an ancestor of `99578e6d`, and `99578e6d` is not an ancestor of it; the gift-card changes reached the baseline branch through subsequent merging. The payout change is later in the baseline branch's history. The two trees contain 539 and 544 service `.ts` files respectively. These are net tree differences, not evidence that a file was introduced chronologically after the baseline commit. The payout changes include `backend/prisma/migrations/20261218000000_secure_payout_account_changes/migration.sql`; it was not applied or rollback-tested in this investigation.

## Governance disposition required

An authorized owner should review the prior pending sign-offs and each change's production/security scope, determine the correct approved disposition under `docs/ops/production-stabilization-backlog.md`, document any approved exception through that process, and rerun the gate. Do not delete working code, manufacture approval, or re-pin counts merely to force a pass. Whether Express Checkout requires new frozen surfaces and which exception could be appropriate remains subject to the completed audit and governance review.

## Full commit file inventory

The table above identifies the **five added service modules and two added models** that explain the measured net gate delta. The complete file inventories below are broader: they include modified functionality and files not counted by that delta. `A` means added by that commit; `M` means modified. These lists are commit diffs, not instructions to remove or change anything.

### `00f94952683b9b05a58f2c071913b1e8302fcf5e`

| Change | File |
|---|---|
| M | `backend/prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma` |
| M | `backend/prisma/domains/15_security_healthcare_regulated_invoicing.prisma` |
| M | `backend/prisma/migration-contract.json` |
| A | `backend/prisma/migrations/20261218000000_secure_payout_account_changes/migration.sql` |
| M | `backend/src/controllers/accountSecurity.controller.ts` |
| M | `backend/src/controllers/creator.controller.ts` |
| M | `backend/src/controllers/giftCardTrading.controller.ts` |
| M | `backend/src/controllers/vendorSettlement.controller.ts` |
| M | `backend/src/routes/accountSecurity.routes.ts` |
| M | `backend/src/routes/vendorSettlement.routes.ts` |
| M | `backend/src/services/creatorOnboarding.service.ts` |
| M | `backend/src/services/giftCardTrading/securityCrypto.ts` |
| M | `backend/src/services/giftCardTrading/withdrawal.service.ts` |
| M | `backend/src/services/identitySecurity/adminPinVerification.service.ts` |
| M | `backend/src/services/identitySecurity/crypto.ts` |
| A | `backend/src/services/identitySecurity/payoutAccountChange.service.ts` |
| M | `backend/src/services/identitySecurity/payoutProtection.service.ts` |
| M | `backend/src/services/identitySecurity/securityAudit.service.ts` |
| M | `backend/src/services/identitySecurity/securityReviewCenter.service.ts` |
| M | `backend/src/services/identitySecurity/supportAccess.service.ts` |
| A | `backend/src/services/vendorAccount.service.ts` |
| M | `backend/src/services/vendorPayout.service.ts` |
| M | `backend/src/services/vendorSettlement.service.ts` |
| M | `backend/tests/licenseActivation.test.ts` |
| M | `backend/tests/payoutProtectionDb.test.ts` |
| A | `backend/tests/vendorAccount.test.ts` |
| M | `backend/tests/vendorPayoutHttpApiRlsDb.test.ts` |
| M | `docs/ops/security-identity-payout-protection.md` |
| M | `frontend/src/app/dashboard/gift-card-trading/page.tsx` |
| M | `frontend/src/app/vendor/onboarding/page.tsx` |
| A | `frontend/src/components/payout/PreviousPayoutAccountVerification.tsx` |
| M | `frontend/src/components/security/SecurityReviewCenter.tsx` |
| M | `frontend/src/components/vendorSettlement/VendorSettlementEngine.tsx` |
| M | `frontend/src/lib/securityStatus.ts` |
| A | `mobile/src/components/payout/PreviousPayoutAccountVerification.tsx` |
| M | `mobile/src/lib/securityStatus.ts` |
| M | `mobile/src/screens/vendor/VendorOpsScreens.tsx` |
| M | `mobile/src/screens/wallet/WalletScreen.tsx` |
| M | `mobile/src/services/account.service.ts` |
| M | `mobile/src/services/vendor.service.ts` |

### `1af2ca642e130c384f25105375b36aca36576e1d`

| Change | File |
|---|---|
| M | `EXTERNAL_GIFT_CARD_MARKETPLACE.md` |
| M | `backend/src/controllers/externalGiftCardMarketplace.controller.ts` |
| M | `backend/src/controllers/giftCardTrading.controller.ts` |
| M | `backend/src/routes/externalGiftCardMarketplace.routes.ts` |
| A | `backend/src/services/commercialEligibility.ts` |
| M | `backend/src/services/externalGiftCardMarketplace.adapter.ts` |
| M | `backend/src/services/externalGiftCardMarketplace.service.ts` |
| A | `backend/src/services/externalGiftCardProviders.ts` |
| A | `backend/src/services/giftCardTrading/commercialApproval.ts` |
| M | `backend/src/services/giftCardTrading/giftCardTrading.service.ts` |
| M | `backend/src/services/giftCardTrading/providerAdapter.ts` |
| M | `backend/src/services/giftCardTrading/securityCrypto.ts` |
| M | `backend/tests/externalGiftCardMarketplace.test.ts` |
| M | `backend/tests/giftCardTrading.test.ts` |
| A | `docs/windels-global-gift-card-exchange-readiness.md` |
| M | `frontend/src/app/admin/external-gift-cards/page.tsx` |
| M | `frontend/src/app/dashboard/super-admin/gift-card-trading/page.tsx` |

These inventories do not establish owner approval. The journal decision and the disposition of this pre-existing drift remain separate.
