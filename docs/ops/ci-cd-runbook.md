# CI/CD operations runbook

## Current pipeline

The active workflows are:

| Workflow | Trigger | Purpose |
|---|---|---|
| `CI` | pushes to `main` and `release/**`; PRs to `main` | Lint, typecheck, tests, contract drift, dependency/secret scanning, real-PostgreSQL migration and tenant-isolation evidence, and the 13-criterion release gate. Feature branches with open PRs run once through the PR event rather than duplicating the full pipeline on both push and PR events. |
| `Frontend preview` | PRs that change frontend/UI files | Builds the production bundle on every matching PR, retains a standalone artifact for 14 days, and deploys a hosted Vercel preview when repository preview credentials are configured. |
| `Release artifacts` | successful `CI` push run on `main` | Builds backend/frontend OCI images, publishes immutable SHA tags and `main` tags to GHCR, creates SPDX SBOMs, keyless-signs image digests, attaches SBOM attestations and GitHub build provenance, and retains the SBOM evidence for 90 days. |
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

Verify both the signature and attestations before promotion. Keep the previously deployed backend/frontend digest pair in deployment history. Rollback means redeploying that pair; it does **not** mean rebuilding an old source tag. Database rollback remains forward-fix only unless a migration-specific, tested rollback procedure says otherwise.

## Operational ownership

- A failed CI gate blocks merge/release; do not rerun until the failure is understood.
- Expired dependency exceptions fail the audit gate and require remediation or a reviewed extension.
- A release workflow failure leaves the prior digest deployed and must alert release engineering.
- Treat unsigned images, missing provenance, or missing SBOM attestations as non-releasable.
- Secret-scanner PR comments are disabled. Its token grants only `contents: read` and `pull-requests: read` (needed to resolve the PR commit range); findings still fail the check and appear in its summary. Do not add write permission or broad scanner exclusions.
- Pin changes to job display names: branch protection refers to those names verbatim.
