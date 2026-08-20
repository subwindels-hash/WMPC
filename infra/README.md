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
Internet ──► ALB (80→301→443, ACM)
                ├── /api/*, /health, /socket.io  ──► ECS Fargate backend (private subnets)
                └── /*                          ──► ECS Fargate frontend (private subnets)
                                                        │
        VPC: 2–3 AZs, public/private subnets, NAT ─────┤
        RDS PostgreSQL 16 (encrypted, backups, deletion-protection in prod)
        ElastiCache Redis 7 (TLS + auth token)         │
        SSM SecureString parameters (DATABASE_URL, REDIS_URL, JWT secrets)
        ECS task role reads SSM via /wmpc-*/ IAM policy
        CPU target-tracking autoscaling on both services
```

## Apply

```bash
cd infra/terraform/aws
terraform init          # + configure the s3 backend block in versions.tf
terraform plan -var backend_image=... -var frontend_image=...
terraform apply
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

## Honest validation note

The sandbox has no `terraform`/`helm`/`docker` binaries and no egress to
HashiCorp/Helm registries, so these files are **structurally verified, not
executed**:

- `npm --prefix backend run infra:check` (`backend/scripts/validate-infra.mjs`)
  asserts every required file exists, parses all pure-YAML (Chart.yaml,
  values.yaml, root docker-compose.yml), parses Helm templates after stripping
  `{{ ... }}` expressions, checks Dockerfile hygiene (non-root USER, EXPOSE,
  HEALTHCHECK) and Terraform structure (terraform/provider blocks, balanced
  braces, resource/variable/output presence).
- The same checks run as vitest guards (`tests/infrastructureAsCode.test.ts`)
  and in CI + the release gate (criterion #13).

Real `terraform validate` / `helm template` / `docker build` must run on a
provisioned runner before first deploy — that is operational evidence, not
code, and stays on the release blockers list.
