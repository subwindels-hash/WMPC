# WMPC Infrastructure as Code (STEP 206 / STEP 226)

**Status:** ✅ DONE (2026-08-15, session 37) — closes the audit row
"IaC: 🔴 No Terraform, no Helm charts, no Kubernetes manifests, no
Dockerfile. Only a 38-line docker-compose.yml."

## What this directory provides

```
infra/
├── README.md                  ← this file
├── docker/
│   ├── backend.Dockerfile     ← multi-stage Node 22, offline WASM Prisma client, non-root
│   ├── frontend.Dockerfile    ← Next.js standalone multi-stage
│   └── .dockerignore.*
├── terraform/aws/             ← AWS topology (single region, Terraform ≥1.6 / AWS provider 5.x)
│   ├── versions.tf  variables.tf  main.tf  network.tf
│   ├── database.tf  cache.tf  secrets.tf  app.tf  outputs.tf
├── observability/             ← Prometheus, Alertmanager, Grafana provisioning
│   ├── prometheus/            ← scrape config + 10 alert rules
│   ├── alertmanager/          ← grouping, inhibition, internal receivers
│   └── grafana/               ← datasource + 16-panel production dashboard
└── helm/wmpc/                 ← Kubernetes chart (backend + frontend + migrate hook)
    ├── Chart.yaml  values.yaml  README.md
    └── templates/  (_helpers, configmap, secret, deployments, job, services, ingress, hpa)
```

## Topology (Terraform)

```
Internet ──► Route53 ──► ALB (443/HTTPS only, ACM)
                              ├── /api/*, /health, /socket.io  ──► ECS API
                              └── /*                          ──► ECS frontend
                                                                      │
        VPC: 2–3 AZs, public/private subnets, NAT ────────────────────┤
        RDS PostgreSQL 17 (TLS, encrypted gp3, backups)               │
        ElastiCache Redis 7 (TLS + auth) ──► independent ECS workers  │
        Private versioned S3 uploads ◄── ClamAV sidecar fail-closed scan ─┤
        One-off migration/seed ECS task runs before service update
        SSM SecureString parameters + task/execution-role IAM
        ECR immutable SHA images, scan-on-push; ECS circuit-breaker rollback
```

## Hosted staging deployment

The credential-gated `.github/workflows/staging.yml` deployment builds and
publishes immutable ECR images, provisions migration-ready dependencies, runs
checksum-validated migrations and the idempotent staging seed, then starts the
API/frontend/worker services and executes HTTPS smoke tests. See
`docs/ops/staging-runbook.md` for the one-time AWS/OIDC/state bootstrap,
required GitHub variables and rollback drill.

For manual Terraform inspection:

```bash
terraform -chdir=infra/terraform/aws init -backend=false
terraform -chdir=infra/terraform/aws validate
terraform -chdir=infra/terraform/aws plan -var-file=staging.tfvars
```

## Images

```bash
docker build -f infra/docker/backend.Dockerfile  -t <repo>/backend:<tag>  .
docker build -f infra/docker/frontend.Dockerfile -t <repo>/frontend:<tag> .
```

The backend image builds the Prisma client **offline** (embedded WASM query
compiler — no `binaries.prisma.sh` download), so it builds in egress-restricted
CI. `frontend/next.config.mjs` uses `output: 'standalone'` for a minimal
runtime image.

## Observability

```bash
export GRAFANA_ADMIN_PASSWORD='from-your-secret-manager'
docker compose --profile observability up -d
npm --prefix backend run observability:check
npm --prefix backend run observability:drill
```

Grafana is available on port 3001, Prometheus on 9090 and Alertmanager on 9093.
See `docs/ops/observability-runbook.md` for production token, ingress, receiver,
alert-response and evidence requirements.

## Kubernetes

```bash
helm upgrade --install wmpc ./infra/helm/wmpc --namespace wmpc \
  --set image.tag=<tag> --set secrets.DATABASE_URL=... ...
```

See `helm/wmpc/README.md` for details (migrate hook, probes, HPA, hardening).
Server-rendered pages use `API_INTERNAL_URL` to reach the API: the chart sets
it to the backend Service by default, and the ECS task definition uses the
site's ALB domain. For other deployments with separate frontend and API
containers, set it to an absolute API base ending in `/api/v1`. This is a
server-only setting; browser requests still use the same-origin API route.

## Validation levels

The credential-free CI job structurally verifies these files without requiring
Terraform, Helm, Docker or an AWS account:

- `npm --prefix backend run infra:check` (`backend/scripts/validate-infra.mjs`)
  asserts every required file exists, parses all pure-YAML (Chart.yaml,
  values.yaml, root docker-compose.yml), parses Helm templates after stripping
  `{{ ... }}` expressions, checks Dockerfile hygiene (non-root USER, EXPOSE,
  HEALTHCHECK) and Terraform structure (terraform/provider blocks, balanced
  braces, resource/variable/output presence).
- The same checks run as vitest guards (`tests/infrastructureAsCode.test.ts`
  and `tests/stagingInfrastructure.test.ts`) and in CI + release gate #13.

The staging workflow provides the higher evidence level: real Terraform
validation/apply, Docker builds, AWS migration/seed tasks, ECS stabilization and
HTTPS smoke tests. Until a successful credentialed run exists, the environment
must remain labelled **deployable, not hosted/certified**.
