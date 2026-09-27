# Vendor golden-path onboarding

## Outcome

The supported seller launch path is:

1. register a vendor identity and business profile;
2. save a public store name;
3. submit an owned settlement account for verification;
4. create or publish the first typed product;
5. enter the vendor dashboard.

New vendors registered through the primary registration flow are sent to `/vendor/onboarding`. Returning vendors can reopen the checklist from the vendor dashboard.

## Completion integrity

`GET /api/v1/creator/onboarding` derives each milestone from source records on every read:

| Milestone | Source of truth |
|---|---|
| Business profile | non-empty `vendor_profiles.business_name` and `what_are_you_selling` |
| Store identity | non-empty `vendor_store_settings.GENERAL.store_name` |
| Settlement | owned settlement account with bank/provider identifier, bank name, and account holder |
| First product | at least one product owned by the authenticated vendor |

The compatibility completion endpoint cannot self-certify a milestone. It returns `409 ONBOARDING_PREREQUISITE` until the corresponding source record exists. Settlement setup ignores client-supplied vendor IDs and always writes for the authenticated vendor.

The checklist record is updated only when derived state changes. Once complete, `time_to_launch_seconds` measures from checklist creation to the final persisted milestone. It is a product funnel measurement, not a financial or identity-verification SLA.

## Operational checks

- Investigate vendors stalled at one step using the source record listed above.
- A `PENDING` settlement verification means details were submitted; payouts remain governed by the settlement engine's verification and eligibility gates.
- Never ask a vendor to mark a step complete manually or alter `creator_onboarding` directly.
- Product drafts count as a created first product. Publishing remains an explicit vendor choice.
- Full account identifiers are accepted only by the authenticated write endpoint and are not returned in the onboarding response.

## Release smoke

1. Register a new vendor with business name and selling description.
2. Confirm automatic authentication redirects to `/vendor/onboarding`.
3. Save the store name and observe progress change.
4. Submit settlement details and confirm only completion state is returned.
5. Create the first typed product via the onboarding link.
6. Confirm return to the checklist, 100% completion, and dashboard CTA.
