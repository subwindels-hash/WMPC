# WMPC Helm Chart

Deploys the WMPC backend API, an independently scalable BullMQ worker service,
and the Next.js frontend, plus a one-shot `prisma migrate deploy` hook job.

## Install

```bash
helm repo add wmpc file://infra/helm/wmpc   # or package + push to a chart repo
helm upgrade --install wmpc ./infra/helm/wmpc \
  --namespace wmpc --create-namespace \
  --set image.tag=<build> \
  --set secrets.DATABASE_URL='postgresql://...' \
  --set secrets.REDIS_URL='redis://...' \
  --set secrets.JWT_ACCESS_SECRET='...' \
  --set secrets.JWT_REFRESH_SECRET='...'
```

The migrate Job runs on `pre-install`/`pre-upgrade` hooks: a failed migration
aborts the release. `helm.sh/hook-delete-policy: before-hook-creation` keeps
it re-runnable.

## Layout

| Template | Purpose |
|---|---|
| `backend-deployment.yaml` | API-only process, `/health` probes, non-root |
| `worker-deployment.yaml` | BullMQ processors, Redis readiness, queue metrics and graceful draining |
| `frontend-deployment.yaml` | Next.js standalone server |
| `migrate-job.yaml` | Prisma migrations, pre-deploy hook |
| `configmap.yaml` / `secret.yaml` | non-secret env vs `values.secrets` (override or use External Secrets) |
| `ingress.yaml` | path routing: `/` → frontend, `/api`, `/health`, `/socket.io` → backend |
| `hpa.yaml` | CPU target-tracking autoscaling (toggleable per component) |

## Production hardening notes

- **Secrets**: `values.secrets` ships with placeholders. In real clusters use
  SealedSecrets or the External Secrets Operator instead of committing
  `stringData`.
- **TLS**: terminate at the ingress (cert-manager) or the ALB (Terraform
  module) — never in the pod.
- **readOnlyRootFilesystem** is enabled for the backend; nothing in the app
  writes to the container FS at runtime.
