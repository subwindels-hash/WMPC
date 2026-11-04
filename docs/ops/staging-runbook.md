# Hosted staging environment runbook

## Status

The repository now contains an executable AWS staging path, not an embedded-database simulation. Provisioning is intentionally credential-gated: no cloud resources exist until an AWS account, DNS name and GitHub environment are connected. Never mark staging **hosted** or **certified** merely because Terraform validates.

The stack provides:

- Private RDS PostgreSQL 17 with TLS, encrypted gp3 storage, autoscaling storage and 14-day backups
- Private, encrypted ElastiCache Redis 7 with auth and TLS
- Private, encrypted, versioned S3 upload storage; public ACLs are blocked
- Independent ECS Fargate API, frontend and BullMQ worker services
- A one-off migration/seed task that runs before application services update
- ALB HTTPS termination, ACM certificate and optional Route53 alias
- ECR repositories with immutable tags and scan-on-push
- CloudWatch logs and ECS deployment circuit-breaker rollback
- Idempotent `staging-certification` tenant bootstrap
- Fail-closed configuration preflight with retained machine-readable evidence
- Connected AWS prerequisite checks before Terraform mutates infrastructure
- Post-deployment health, security-header, frontend and API-routing smoke tests

## One-time AWS bootstrap

Use a dedicated non-production AWS account. From an administrator workstation:

```bash
aws cloudformation deploy \
  --stack-name wmpc-staging-bootstrap \
  --template-file infra/bootstrap/aws-staging-state.yaml \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    StateBucketName=<globally-unique-state-bucket> \
    StateAccessLogBucketName=<globally-unique-state-access-log-bucket> \
    CertificationBucketName=wmpc-staging-uploads-<account-id> \
    Route53ZoneId=<staging-hosted-zone-id-or-empty>
```

If the account already has the GitHub Actions OIDC provider, do not create a duplicate. Import/reuse that provider and create only the required roles, state/log buckets, key and lock table. The deployment role is trusted only for the protected `staging` GitHub environment and no longer attaches account-wide `AdministratorAccess`; its inline policy enumerates service actions and scopes state, IAM, S3, SSM, and service resources to the staging namespace where AWS supports resource scoping. Some EC2 create/describe operations necessarily use `Resource: "*"`; the AWS account/security owner must review and simulate the policy against the exact staging plan before applying it. This source policy has not been applied or permission-simulated. Never reuse this role for provider certification or production. The separate provider-certification role can only put/get/delete objects under `certification/*` in the explicitly named staging uploads bucket.

The retained state bucket is versioned, public-access-blocked, TLS-protected by the deployment path, access-logged to a separate private bucket, and encrypted with a rotating customer-managed KMS key. The DynamoDB lock table has point-in-time recovery and uses that CMK. The access-log destination uses SSE-S3 because AWS log-delivery services require that encryption mode; it is private and retained separately. State can contain the generated/provided database password, JWT secrets, and constructed `DATABASE_URL` (the `sensitive` flag only redacts CLI output). The runtime SSM SecureString parameters use a separate rotating CMK; create external provider parameters with the Terraform `runtime_secrets_kms_key_arn` output as their KMS key ID. Never export state into CI artifacts or source control. These controls are source changes only until CloudFormation is reviewed/applied and the AWS account is inspected.

Request an ACM certificate in the deployment region, validate it in DNS and choose a staging hostname such as `staging.example.com`.

## GitHub configuration

Create a protected GitHub environment named `staging`, then add repository variables:

| Variable | Example |
|---|---|
| `STAGING_AWS_ROLE_ARN` | CloudFormation `DeploymentRoleArn` output |
| `STAGING_AWS_REGION` | `eu-west-1` |
| `STAGING_TF_STATE_BUCKET` | CloudFormation `StateBucketName` output |
| `STAGING_TF_LOCK_TABLE` | `wmpc-staging-terraform-lock` |
| `STAGING_DOMAIN` | `staging.example.com` |
| `STAGING_ACM_CERTIFICATE_ARN` | Validated regional ACM certificate ARN |
| `STAGING_ROUTE53_ZONE_ID` | Hosted zone ID; optional if DNS is managed elsewhere |
| `STAGING_PROVIDER_SECRET_PARAMETER_ARNS` | JSON map of runtime environment names to SSM SecureString ARNs; see provider certification runbook |

No static AWS access key is required. Restrict the environment to the `main` branch and require a reviewer for manual rollback runs.

## Preflight contract

Every automatic or manual staging run now starts with `scripts/staging-preflight.mjs`. The preflight fails closed before AWS authentication when required configuration is missing or inconsistent. It validates:

- a full immutable source commit and an allowed deploy/rollback mode;
- AWS region, OIDC role, state bucket, lock table, staging hostname and certificate formats;
- matching AWS partition, account and region across the role, certificate and provider SSM parameters;
- provider secret-map JSON, uppercase runtime variable names and SSM ARN shape;
- optional Route53 hosted-zone ID shape.

The workflow retains `staging-preflight-<commit>.json` for 90 days even when validation fails. The report intentionally contains identifiers and counts only, never provider secret values. Its `deploymentAuthorized` field is always `false`: structural preflight evidence is not hosted-infrastructure evidence and cannot authorize production.

After OIDC authentication, the deployment separately proves that the caller account matches the configured role, the state bucket is reachable, the DynamoDB lock table is active, the ACM certificate is issued and the optional hosted zone exists.

## Immutable deployment evidence

After services stabilize and smoke checks pass, `scripts/staging-evidence.mjs` validates and writes `staging-deployment-evidence.json`. The workflow retains it as `staging-deployment-evidence-<commit>` for 90 days. The bundle records:

- source commit, deploy/rollback mode, workflow run and attempt;
- AWS account and region plus the HTTPS staging URL;
- backend/frontend immutable image URIs and SHA-256 ECR digests;
- API, frontend and worker task-definition ARNs, desired/running/pending counts and completed rollout state;
- successful migration and seed ECS task ARNs and exit codes;
- smoke-check results and non-sensitive Terraform state coordinates.

The evidence validator fails closed for mutable tags, missing digests, unstable services, failed tasks, incomplete smoke proof, or any secret-bearing field name. A valid report uses `HOSTED_STAGING_DEPLOYMENT_OBSERVED` but always keeps `productionAuthorized: false`: staging evidence is necessary for Phase 2, not permission to deploy production. Pair a rollback-mode report with the original deploy report to evidence the rollback drill.

Operators can reproduce the credential-free contract check before configuring GitHub:

```bash
SOURCE_SHA=<40-character-commit> \
DEPLOY_MODE=deploy \
STAGING_AWS_ROLE_ARN=arn:aws:iam::<account>:role/wmpc-staging-deploy \
AWS_REGION=eu-west-1 \
STAGING_TF_STATE_BUCKET=<state-bucket> \
STAGING_TF_LOCK_TABLE=wmpc-staging-terraform-lock \
STAGING_DOMAIN=staging.example.com \
STAGING_ACM_CERTIFICATE_ARN=arn:aws:acm:eu-west-1:<account>:certificate/<uuid> \
TF_VAR_provider_secret_parameter_arns='{}' \
node scripts/staging-preflight.mjs
```

## Deployment sequence

A successful `CI` run on `main` produces signed release artifacts. A successful `Release artifacts` run then starts `Staging deployment`:

1. Validate the configuration contract and retain the preflight report.
2. Assume the staging role through GitHub OIDC and verify connected AWS prerequisites.
3. Initialize encrypted, locked remote Terraform state.
4. Bootstrap immutable ECR repositories and publish commit-SHA images.
5. Provision the migration task and its transitive VPC/RDS/Redis/S3 dependencies without starting the API.
6. Apply every migration with SHA-256 drift detection.
7. Idempotently create the staging certification tenant.
8. Reconcile the complete stack and wait for API/frontend/worker stability.
9. Run HTTPS smoke tests.
10. Validate and retain the immutable deployment evidence bundle.

Database migration failure stops deployment before services receive the new task definition. Applied migrations are forward-only.

## Manual deployment and rollback drill

Use **Actions → Staging deployment → Run workflow**. For a normal redeploy choose `deploy` and provide the full commit SHA. To prove rollback:

1. Record the currently deployed SHA.
2. Select an earlier successful SHA whose images remain in staging ECR.
3. Run with `mode=rollback` and that SHA. The workflow refuses missing images, reapplies the prior task definitions and runs all smoke checks.
4. Run again with `mode=rollback` and the original SHA to return staging to the current release.
5. Attach both workflow URLs to the release evidence.

Rollback changes application images only. It never reverses database migrations. If older code cannot operate on the additive schema, roll forward with a fix.

## Direct validation

```bash
cp infra/terraform/aws/staging.tfvars.example /tmp/staging.tfvars
# Fill real values, then:
terraform -chdir=infra/terraform/aws init -backend=false
terraform -chdir=infra/terraform/aws validate

STAGING_URL=https://staging.example.com scripts/staging-smoke.sh
```

For upload validation, upload an allowed test image through the chat or builder endpoint, confirm the object exists under `uploads/` in the private bucket, retrieve it through `/uploads/<generated-name>`, then verify unauthenticated direct S3 access is denied.

## Cost and shutdown

RDS, NAT Gateway, ElastiCache, ALB and Fargate incur continuous cost. Configure an AWS Budget before the first apply. A full `terraform destroy` is acceptable only for staging after evidence and required data are exported; the remote state bootstrap stack is retained separately.
