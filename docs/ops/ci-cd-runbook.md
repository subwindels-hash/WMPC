# CI/CD operations runbook

## Current pipeline

The active workflows are:

| Workflow | Trigger | Purpose |
|---|---|---|
| `CI` | pushes to `main` and `release/**`; PRs to `main` | Lint, typecheck, tests, contract drift, dependency/secret scanning, real-PostgreSQL migration and tenant-isolation evidence, and the 13-criterion release gate. Feature branches with open PRs run once through the PR event rather than duplicating the full pipeline on both push and PR events. |
| `Frontend preview` | PRs that change frontend/UI files | Builds the production bundle on every matching PR, retains a standalone artifact for 14 days, and deploys a hosted Vercel preview when repository preview credentials are configured. |
| `Release artifacts` | successful `CI` push run on `main` | Builds backend/frontend OCI images, publishes immutable SHA tags and `main` tags to GHCR, creates SPDX SBOMs, keyless-signs image digests, attaches SPDX and SLSA v0.2 provenance attestations with cosign, verifies all three against the published digest, and retains the SBOM and provenance evidence for 90 days. |
| `Staging deployment` | successful release on `main`, or manual deploy/rollback | Uses AWS OIDC and remote Terraform state, publishes immutable ECR images, migrates and seeds RDS before service rollout, deploys separate API/frontend/worker tasks, then runs HTTPS smoke tests. See `staging-runbook.md`. |
| `Provider certification` | weekly or manual | Makes real sandbox/provider calls for payments, storage/malware, email and private AI; full mode performs explicitly approved sandbox refunds. See `provider-certification-runbook.md`. |

Release publication uses `workflow_run` and checks the source event, repository, branch, commit, and CI conclusion. It therefore cannot publish an image for a failed PR or a failed/directly bypassed CI run.

## Required branch checks

Run the following once with a repository administrator identity:

```bash
scripts/configure-main-protection.sh subwindels-hash/WMPC
```

The script makes all seven CI jobs required, requires the branch to be current, requires one non-stale approval and resolved review conversations, applies the rule to administrators, and disables force pushes/deletion.

The automation identity used during implementation had only `Administration:read`. GitHub also reported that protected branches/rulesets require GitHub Pro for this private repository. Consequently the workflow is active, but applying the server-side protection remains an account/plan operation. Do not describe the checks as *required* until the script succeeds and the rule is visible under **Settings → Branches**.

## Hosted frontend previews

The preview build needs no credentials. To turn on hosted deployments, create:

- Repository variable `VERCEL_ORG_ID`
- Repository variable `VERCEL_PROJECT_ID`
- Repository secret `VERCEL_TOKEN`
- Optional repository variable `PREVIEW_API_URL` (defaults to same-origin `/api/v1`)

Configure the Vercel project root as `frontend`. The workflow never exposes deployment credentials to forked pull requests. The `pr-preview` GitHub environment records the deployment URL. Configure the preview platform to route `/api/v1`, `/socket.io`, and `/uploads` to a non-production backend; a frontend URL backed by production data is not an acceptable preview.

After credentials are added, verify with a frontend-only PR:

1. `Frontend preview build` is green.
2. The uploaded `frontend-preview-pr-N` artifact can start with `node server.js` after extraction.
3. `Frontend preview deployment` records a unique HTTPS URL.
4. The URL can reach the preview API and does not call browser-side `localhost`.
5. Closing/removing previews follows the hosting provider's retention policy.

## Release verification and rollback

Use image digests, never mutable tags, in staging/production:

```bash
cosign verify \
  --certificate-identity-regexp 'https://github.com/subwindels-hash/WMPC/.github/workflows/release.yml@refs/heads/main' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  ghcr.io/subwindels-hash/wmpc-backend@sha256:<digest>
```

Verify both the signature and attestations before promotion:

```bash
IDENTITY='https://github.com/subwindels-hash/WMPC/.github/workflows/release.yml@refs/heads/main'
ISSUER='https://token.actions.githubusercontent.com'
IMAGE='ghcr.io/subwindels-hash/wmpc-backend@sha256:<digest>'

cosign verify-attestation --type spdxjson \
  --certificate-identity "$IDENTITY" --certificate-oidc-issuer "$ISSUER" "$IMAGE"
cosign verify-attestation --type slsaprovenance \
  --certificate-identity "$IDENTITY" --certificate-oidc-issuer "$ISSUER" "$IMAGE"
```

The release workflow runs these same three verifications against the digest it
has just published, so a release that produced no usable attestation fails in
the pipeline rather than at promotion. Keep the previously deployed backend/frontend digest pair in deployment history. Rollback means redeploying that pair; it does **not** mean rebuilding an old source tag. Database rollback remains forward-fix only unless a migration-specific, tested rollback procedure says otherwise.

### Where provenance comes from, and why not from GitHub

`actions/attest-build-provenance` is attempted **only when the repository is
public**. GitHub's attestations API refuses to persist an attestation for a
repository without the entitlement and the action turns that refusal into a job
failure:

```text
Failed to persist attestation: Feature not available for user-owned private
repositories. To enable this feature, please make this repository public.
```

That failed every release this repository has produced — runs
[36305685627](https://github.com/subwindels-hash/WMPC/actions/runs/36305685627)
and
[36322578515](https://github.com/subwindels-hash/WMPC/actions/runs/36322578515),
both matrix legs, in both cases *after* the images had been pushed. The images
were fine; what the failure destroyed was the SBOM evidence upload and the
release summary (skipped as downstream steps) and the staging deployment, which
requires a successful release run.

The condition tests visibility alone and therefore deliberately under-attests:
provenance for a non-public repository is an entitlement, so an
organisation-owned private repository on a plan without it fails identically,
and a narrower "private and user-owned" test would read as precision while
still breaking those releases.

Provenance itself is not skipped. `scripts/ci/build-provenance-predicate.mjs`
emits a SLSA v0.2 predicate — builder identity, source commit, entry point,
build window — and cosign attaches it to the immutable digest over the same
keyless path that already carries the SBOM. The predicate declares
`reproducible: false` and incomplete environment/materials, because the build
reaches the network and does not enumerate its inputs. A provenance document
that overstated that would be worse than none.

When the GitHub attestation is skipped the run emits a `::notice::` saying so,
and the job summary states which attestations exist. A green run never implies
provenance it does not have.

## Operational ownership

- A failed CI gate blocks merge/release; do not rerun until the failure is understood.
- Expired dependency exceptions fail the audit gate and require remediation or a reviewed extension.
- A release workflow failure leaves the prior digest deployed and must alert release engineering.
- Treat unsigned images, missing provenance, or missing SBOM attestations as non-releasable.
- Secret-scanner PR comments are disabled. Its token grants only `contents: read` and `pull-requests: read` (needed to resolve the PR commit range); findings still fail the check and appear in its summary. Do not add write permission or broad scanner exclusions.
- Pin changes to job display names: branch protection refers to those names verbatim.
