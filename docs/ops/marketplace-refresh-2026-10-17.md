# Global marketplace refresh — 17 October 2026

## Scope

This update improves the website experience, navigation and frontend account boundaries. It is **not production certification** and does not replace the external infrastructure, provider, accessibility, legal or recovery approvals recorded in `docs/ops/production-status.json`.

- All 11 homepage templates use the shared site menu, full page directory and professional footer. Public destinations come from one route catalogue; unit tests check that public pages are not orphaned. Account destinations remain role-aware.
- The full directory filters private destinations using a verified session, including its initial server HTML. Public cart access remains available. Keyboard users can open the shared navigation, tab through ordinary links and close it with Escape, restoring focus to the trigger.
- Public information and gift-card pages do not promote wallets to guests. Seller onboarding points to business registration, and animal-marketplace administrator controls require a verified super-administrator account. Public copy avoids invented inventory sizes, vendor counts and payout guarantees.
- Public creator, affiliate and digital-library pages explain the offering without requesting private workspace data. Creator publishing requires an appropriate account role. Commercial percentages and service guarantees are not invented.
- Shopping pages provide an accessible product catalogue, search, responsive product details and gallery, a device-persisted guest cart, and sign-in-protected multi-vendor checkout. Prices remain denominated in NGN; a currency selector is not represented as real price conversion.
- Wallet links, balances, payment chips, gift controls and private requests are hidden from guests and from unverified or revoked sessions. A saved token alone does not authorize the UI. Protected components do not mount before session and role validation.
- Global session restoration, cross-tab sign-out, immediate local logout and request-ID protection prevent stale wallet/profile/refresh responses from restoring a signed-out account or overwriting another account's state.
- Device carts and saved delivery locations hydrate after the initial render, preventing server/client mismatches. A guest's city or country is not silently assumed. Shipment tracking tolerates missing records, and customers do not see delivery-staff workflow buttons.
- Shared image and voice search controls provide accessible inline errors instead of blocking browser dialogs. Images are validated against the server's image-type and 8 MB constraints, canceled on unmount and can be retried. Voice capture supports stop/cleanup, permission failures and a typed-search fallback; image results retain the existing private device-storage contract.

## Measured local checks and reproducibility

The full frontend unit suite passed **247 tests across 20 files**, including directory privacy, navigation keyboard/ARIA structure, media search, saved-location hydration, wallet/session races, cart hydration and shipment display. The backend suite passed **2,515 tests**, with **219 skipped** in the unconfigured local environment. These are not claims that the skipped integration tests passed.

The backend's strict compiler and normal build now run within this sandbox. Both package scripts use `backend/scripts/run-typescript.mjs`, a tested memory-budgeted wrapper around the installed TypeScript compiler. The project configuration, strict checks, declarations, source maps and source inclusion are unchanged. The wrapper is copied into the backend Docker build stage as well.

On this approximately 4 GB sandbox the wrapper selects a 3328 MiB old-space budget, a 4 MiB semi-space and V8 optimize-for-size. The default old-space budget is bounded by physical/container memory and capped at 4096 MiB. Operators may set `WMPC_TSC_HEAP_MB` to an explicit integer between 512 and 65536 MiB for their own environment; it changes memory allocation, not TypeScript validation. Heavy compiler, build and browser checks run sequentially rather than competing for memory. The release gate validates the complete Prisma schema in a short-lived child process, releasing the schema parser's WASM/DMMF memory before launching the compiler. An initial full-gate attempt retained that memory in the parent and hit the bounded timeout; that attempt is not claimed as a pass.

The complete **14-check repository gate passed in 575 seconds**, including the normal backend typecheck and build. The frontend production build generated **326 entries** with **102 kB** shared first-load JavaScript; these entries are not certified business capabilities. **All 45 deterministic production-browser journeys passed**, including the new directory/server-HTML privacy, keyboard menu, image retry, voice fallback, international-location hydration and guest public-copy checks. Current results are also recorded in the machine-readable production status.

The release gate now retains fresh compiler/test/build command output under the ignored `operations/evidence/` directory, runs the frontend privacy/regression suite in addition to backend tests and requires strict source-and-log inventory verification. Capability and documentation catalogues are regenerated from source. Governance-document markers are explicitly not described as completed human approvals, a formal accessibility audit, a hosted recovery drill or production certification.

Production-browser journeys use deterministic API and CDN-image stubs, covering all 11 homepage themes at desktop and mobile widths alongside shopping and account journeys. They do not validate live payment/provider integrations or constitute staging certification. Unit accessibility checks and keyboard journeys likewise do not replace an independent WCAG audit.

## Hosted checks blocked

The account's inspected GitHub Actions checks did not start because of an account payment/spending-limit issue. The [last recorded baseline attempt](https://github.com/subwindels-hash/WMPC/actions/runs/39003367423) targets commit `fb46c88`; PR 51 carries current-head checks after each push. The historical successful run remains historical evidence only. The owner must resolve billing/spending configuration and rerun the current checks and preview deployment.

No gates are disabled, no external certification is inferred, and the release status remains **NOT_PRODUCTION_CERTIFIED**.
