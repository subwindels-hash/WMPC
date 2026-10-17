# Global marketplace refresh — 17 October 2026

## Scope

This update improves the website experience, navigation and frontend account boundaries. It is **not production certification** and does not replace the external infrastructure, provider, accessibility, legal or recovery approvals recorded in `docs/ops/production-status.json`.

- All 11 homepage templates use the shared site menu, full page directory and professional footer. Public destinations come from one route catalogue; unit tests check that public pages are not orphaned. Account destinations remain role-aware.
- Public creator, affiliate and digital-library pages explain the offering without requesting private workspace data. Creator publishing requires an appropriate account role. Commercial percentages and service guarantees are not invented.
- Shopping pages provide an accessible product catalogue, search, responsive product details and gallery, a device-persisted guest cart, and sign-in-protected multi-vendor checkout. Prices remain denominated in NGN; a currency selector is not represented as real price conversion.
- Wallet links, balances, payment chips, gift controls and private requests are hidden from guests and from unverified or revoked sessions. A saved token alone does not authorize the UI. Protected components do not mount before session and role validation.
- Global session restoration, cross-tab sign-out, immediate local logout and request-ID protection prevent stale wallet/profile/refresh responses from restoring a signed-out account or overwriting another account's state.
- The device cart hydrates after React's initial render, preventing server/client mismatches. Shipment tracking tolerates missing records, and customers do not see delivery-staff workflow buttons.

## Measured local checks

The full frontend unit suite passed **212 tests across 14 files**, including wallet/session race regressions, cart hydration and shipment display. The backend suite passed **2,500 tests**, with **219 skipped** in the unconfigured local environment. These are not claims that the skipped integration tests passed.

The production frontend build completed **326 static-page generation entries** with **102 kB** shared first-load JavaScript. These build entries are not a count of certified business capabilities.

Local command output is retained under the ignored `operations/evidence/` directory. Generated documentation and the capability matrix are refreshed from source. **All 33 deterministic browser journeys passed**, including all 11 homepage themes at desktop and mobile widths, multi-vendor checkout, guest private-request restrictions and actual sign-out. API responses and CDN images are stubbed; this is not live payment/provider certification.

Frontend typecheck, frontend/backend lint, schema/baseline consistency, capability/reference checks and the GraphQL, infrastructure, SDK, docs-portal, token and component-catalog drift guards passed.

The full 14-criterion release gate is **not verified**: the backend compiler exhausted available sandbox memory, and an isolated 3 GiB heap trial also hit the V8 heap limit. No current backend typecheck or backend build success is claimed. The runtime backend source was not changed in this marketplace pass. Run those remaining checks in an adequately provisioned environment; they are not waived.

## Hosted checks blocked

The account's current GitHub Actions checks did not start because of an account payment/spending-limit issue. The annotation is attached to the [current hosted attempt](https://github.com/subwindels-hash/WMPC/actions/runs/38999466899). The historical successful run remains historical evidence only. The owner must resolve billing/spending configuration and rerun the current checks and preview deployment.

No gates are disabled, no external certification is inferred, and the release status remains **NOT_PRODUCTION_CERTIFIED**.
