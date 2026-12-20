# Owner decision record — existing feature-freeze drift

**Status: OPEN — owner decisions pending.** This is a request for review, not an approval, exception, baseline update or instruction to remove functionality. It is separate from the proposed checkout journal and [issue #221](https://github.com/subwindels-hash/WMPC/issues/221); neither decision authorizes the other.

## Verified observation

At branch base `145699e86034d37b013fc0e1bc42c508f9d35b2c`, the current freeze gate reports 906 Prisma models against an effective ceiling of 904, and 544 backend service files against 539. The freeze baseline last changed at `99578e6dcda90b9be6d88dd5a6d2ce8f1ba34ae7`; its prior re-pin had owner sign-off pending. The net tree comparison and full commit inventories are recorded in [freeze-drift-investigation.md](freeze-drift-investigation.md). The commits were on different history lines; net tree difference is not proof of chronological addition after the baseline commit.

## Decision A — payout/security change `00f94952683b9b05a58f2c071913b1e8302fcf5e`

Net additions associated with the freeze delta:

- `VendorPayoutAccount` in `backend/prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma`.
- `PayoutAccountChangeVerification` in `backend/prisma/domains/15_security_healthcare_regulated_invoicing.prisma`.
- `backend/src/services/identitySecurity/payoutAccountChange.service.ts`.
- `backend/src/services/vendorAccount.service.ts`.

The commit also contains other changes, including `backend/prisma/migrations/20261218000000_secure_payout_account_changes/migration.sql`; consult the full inventory and security/operations owners before deciding. This record does not authorize payout processing, provider access or changes to existing account protections.

**Owner decision:** Pending. Determine whether this scope and its existing approvals satisfy governance, or direct a separately reviewed remediation that preserves working functionality. Assess the migration, RLS, operational/security implications and prior pending sign-offs. Record the evidence and authorized process; do not invent approval, change the baseline or remove legitimate functionality merely to make the gate pass.

## Decision B — gift-card commercial/provider change `1af2ca642e130c384f25105375b36aca36576e1d`

Net service additions associated with the freeze delta:

- `backend/src/services/commercialEligibility.ts`.
- `backend/src/services/externalGiftCardProviders.ts`.
- `backend/src/services/giftCardTrading/commercialApproval.ts`.

The commit also modifies provider, controller, route, test and frontend files; see the full inventory. This record does not authorize a provider integration, gift-card trade or other financial activity.

**Owner decision:** Pending, independently of Decision A. Determine the approved disposition and required commercial/security/provider review. Preserve existing legitimate functionality. Do not assume that a journal approval or a payout decision covers this scope.

## Gate and authorization constraint

The user instructed that the existing freeze baseline must not be modified or bypassed. If the authorized governance mechanism would require recording an exception there, obtain explicit user and owner direction before taking that step; an open decision record alone cannot make the automated gate pass. After each independent disposition, validate the actual repository tree and rerun the existing unmodified freeze gate. Record exact evidence without manufacturing sign-off. Current status is **freeze failed**, and Express Checkout remains **IN PROGRESS / NOT CERTIFIED**.
