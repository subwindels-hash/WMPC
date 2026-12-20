# FF-2026-11-05: audit-log DELETE removed (feature-freeze exception)

Status: open. Owner sign-off pending. Created in-repo because GitHub issue creation was refused for this integration ("Resource not accessible by integration"). Copy this to a GitHub issue when permitted.

## Feature-freeze exception: audit-log DELETE removed (owner sign-off required)

Type: governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
Branch: `arena/bc854844-wmpc`
Commits:
- `2ebfca0`: security fix. Audit-log routes require ADMIN or SUPER_ADMIN; DELETE /api/v1/audit-logs/{id} removed; POST takes the actor from the authenticated user.
- `f884a9c`: derived artefacts regenerated (GraphQL, SDKs, feature-freeze exception record, census pin).

Metric affected: `openApiOperations` 2392 → 2391 (delta −1). `graphQlMutations` 1325 → 1324.

Why: Before this change, GET /api/v1/audit-logs and its sub-routes required no authentication, and any logged-in user could DELETE audit rows. Audit entries must not be deletable.

Behaviour changes for owners to know about:
- Every audit-log route now requires an ADMIN or SUPER_ADMIN token. Unauthenticated calls get 401; other roles get 403.
- No frontend, SDK, or mobile caller of these routes was found in the repository.

Decision requested:
1. Approve the exception, or
2. Reject it and specify the replacement control.

Until this is decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`.

Reference: the commit to reference is `2ebfca0` (the security fix). The branch name contains `bc854844`, but no commit has that hash.

---

## Owner decision (2026-12-20)

**Held.** The owner reviewed this exception in the 2026-12-20 decision batch and chose "hold — decide later". It remains recorded as "owner sign-off pending" in `docs/ops/feature-freeze-baseline.json`.
