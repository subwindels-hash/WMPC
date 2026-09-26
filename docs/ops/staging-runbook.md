# Hosted staging environment runbook

## Status

The repository now contains an executable AWS staging path, not an embedded-database simulation. Provisioning is intentionally credential-gated: no cloud resources exist until an AWS account, DNS name and GitHub environment are connected. Never mark staging **hosted** or **certified** merely because Terraform validates.

The stack provides:

- Private RDS PostgreSQL 16 with TLS, encrypted gp3 storage, autoscaling storage and 14-day backups
- Private, encrypted ElastiCache Redis 7 with auth and TLS
- Private, encrypted, versioned S3 upload storage; public ACLs are blocked
- Independent ECS Fargate API, frontend and BullMQ worker services
- A one-off migration/seed task that runs before application services update
- ALB HTTPS termination, ACM certificate and optional Route53 alias
- ECR repositories with immutable tags and scan-on-push
- CloudWatch logs and ECS deployment circuit-breaker rollback
- Idempotent `staging-certification` tenant bootstrap
- Post-deployment health, security-header, frontend and API-routing smoke tests

## One-time AWS bootstrap

Use a dedicated non-production AWS account. From an administrator workstation:

```bash
aws cloudformation deploy \
  --stack-name wmpc-staging-bootstrap \
  --template-file infra/bootstrap/aws-staging-state.yaml \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides StateBucketName=<globally-unique-state-bucket>
```

If the account already has the GitHub Actions OIDC provider, do not create a duplicate. Import/reuse that provider and create only the role, state bucket and lock table. Replace the bootstrap role's broad staging-account policy with an organization-approved permissions boundary before applying the pattern to production.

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

## Deployment sequence

A successful `CI` run on `main` produces signed release artifacts. A successful `Release artifacts` run then starts `Staging deployment`:

1. Assume the staging role through GitHub OIDC.
2. Initialize encrypted, locked remote Terraform state.
3. Bootstrap immutable ECR repositories and publish commit-SHA images.
4. Provision the migration task and its transitive VPC/RDS/Redis/S3 dependencies without starting the API.
5. Apply every migration with SHA-256 drift detection.
6. Idempotently create the staging certification tenant.
7. Reconcile the complete stack and wait for API/frontend/worker stability.
8. Run HTTPS smoke tests.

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
