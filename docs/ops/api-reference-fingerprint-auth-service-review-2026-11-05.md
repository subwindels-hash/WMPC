# API-reference fingerprint review: `backend/src/services/auth.service.ts`

Status: **awaiting owner approval. The pin has NOT been updated.** Accepting the fingerprint is a human decision. This review makes no change to `backend/docs/api-reference-review.json`, and it does not run `--accept-source-changes`.

Review date: 2026-11-05. Branch `arena/bc854844-wmpc`. Source commit under review: `2eb5f44b` (refresh-token identity fix). Related commits: `002d724a` (migration guard), `a34151c6` (assistant tenant-less accounts), `36cb9be1` (docs). None of the follow-on commits touches `auth.service.ts`.

## 1. Fingerprint facts

| | Value |
|---|---|
| Pin (in `backend/docs/api-reference-review.json`, unchanged) | `7f64a22864ed5641190396ef1ac0cddcd987945235ff31545c803885f734a6a8` |
| Pin matches the file at `6de6645` (base of this branch) | Yes (verified: `git show 6de6645:backend/src/services/auth.service.ts` hashes to the pin) |
| Current file at HEAD `36cb9be1` | `bf0d493c49a8693536aad675806615799d44799d6099f5660a04bf00a53ee981` |
| Diff since base | 1 file, 55 insertions, 60 deletions, all in `2eb5f44b` |
| Pin mechanism | SHA-256 of the raw file bytes (`scripts/generate-public-api-reference.mjs`, enforced by `tests/publicApiReference.test.ts`) |

The mismatch was introduced by `2eb5f44b` alone. At the base commit the auth pin was correct.

## 2. What changed in `auth.service.ts`

- Added `refreshTokenDigest` (SHA-256 hex of the exact refresh-token string) and `storeRefreshToken`. Refresh tokens are stored as digests in the existing unique `token_hash` column, one row per session.
- Logout revokes by `updateMany` on (digest, user). Refresh uses `findFirst` on (digest, user, not revoked, unexpired). Rotation is a compare-and-set.
- Removed the bcrypt `compare` scan over all of a user's refresh rows. Its 72-byte truncation caused cross-session revocation for user ids of five or more digits.
- The password-reset bcrypt path is unchanged. Access-token signing and the login response shape are unchanged.

## 3. Contract impact (verified)

- `node scripts/generate-openapi.mjs --check` on a clean export of `HEAD`: exit 0, "OpenAPI spec current: 1929 paths, 2391 operations".
- In a scratch copy only (`git archive HEAD` to `/tmp`, `--accept-source-changes` run there): the regenerated `frontend/src/lib/public-api-reference.json` is **byte-identical** to the committed artifact. No public REST, GraphQL, or SDK surface changed.
- The repository itself was not modified by these checks. Its pins and working tree are unchanged.

## 4. Security review of the change (summary)

Full evidence is in `docs/ops/security-remediation-refresh-token-2026-11-05.md`.

- Pre-fix: 8 of 10 refresh-token DB tests failed. Post-fix: 10 of 10 pass, and 12 of 12 with the migration tests. The 8 auth suites (326 tests) pass.
- Legacy bcrypt rows can never authenticate, because lookup is by digest only. The migration revokes them. The migration itself was hardened in `002d724a` so it cannot silently report success under FORCE RLS.
- Known residual, not part of this fingerprint decision: reuse of a rotated token does not revoke the whole session family. It is rejected, but its siblings stay live.
- Logout runs under the service context. The probe showed that a service context without a tenant sees all tenants' rows, and logout revokes correctly. This is pre-existing and is not a new hole, but it depends on the service context's platform scope.

## 5. Other mismatched pins (context, from the earlier review)

Five other pins mismatch. Details are in `docs/ops/api-reference-fingerprint-review-2026-11-05.md`.

| File | Changed in | Pin set at |
|---|---|---|
| `src/config/database.ts` | `d4ec75f5` (2026-11-04) | `fec26de9` (2026-11-02) |
| `src/middleware/developerApiAuth.middleware.ts` | `d4ec75f5` | `fec26de9` |
| `src/services/event.service.ts` | `d4ec75f5` | `fec26de9` |
| `src/services/order.service.ts` | `d4ec75f5` | `fec26de9` |
| `src/services/product.service.ts` | `d4ec75f5` | `fec26de9` |

Correction to an earlier note: these five did not change "only in the pins". The pins are unchanged since `fec26de9`. The source files drifted in `d4ec75f5`, which was not reviewed against the pins.

## 6. Decision needed from the owner

1. **The accept script is all-or-nothing.** `generate-public-api-reference.mjs --accept-source-changes` rewrites the whole pin file, so it would also accept the five older drifts. Accepting only `auth.service.ts` needs either a human approval of all six, or a separate, approved change to the tooling. No such change has been made.
2. Options:
   - (a) Review and approve all six. Then run `--accept-source-changes` in a separate commit. This needs the owner's explicit sign-off.
   - (b) Approve `auth.service.ts` only, and approve a per-file tooling change in a separate commit.
   - (c) Leave the pins mismatched. The test `publicApiReference` stays red, and CI should not treat this as passing.
3. Recommendation: option (a), after the owner reviews `2eb5f44b` and the `d4ec75f5` drift. The public contract is unchanged, so the review concerns the security semantics of the source, which Section 4 covers.

## 7. Not decided here

- No pin is updated, bypassed, or removed.
- `NOT_PRODUCTION_CERTIFIED` status is unchanged. This report is not a certification.
