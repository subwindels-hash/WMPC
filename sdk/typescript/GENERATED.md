# WMPC SDK — TypeScript

**Generated artifact (STEP 217 / STEP 222) — do not edit by hand.**

- Language: TypeScript
- Operations: 2433 (1091 queries / 1342 mutations)
- Source: `backend/docs/windels-platform.openapi.yaml` (sha256 `82a9c8e4848a2629…`)
- Regenerate: `npm --prefix backend run sdk:generate`
- Verify in CI: `npm --prefix backend run sdk:check`

## Honest derivation notes

- One method per REST operation, named from its `operationId`.
- Operations whose OpenAPI shapes are not hand-authored (`x-schema-derived: false`)
  accept/return **untyped** values (`Record<string, unknown>` / `object` / `mixed` /
  `Object` / `object?`) — the untyped gap is preserved, never papered over.
- Auth: the client attaches `Authorization: Bearer <token>` and `X-Tenant-ID` when
  configured. Tenant scoping is enforced server-side by PostgreSQL row-level security.
- The runtime (request building, error handling) is hand-written and committed; only
  the operations file is generated.
