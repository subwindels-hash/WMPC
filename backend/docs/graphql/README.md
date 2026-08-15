# WMPC GraphQL Schema (STEP 201 / STEP 222)

**Status:** ✅ DONE (2026-08-15, session 37) — `backend/docs/windels-platform.graphql`

The platform's GraphQL contract, **derived — never hand-written**. It mirrors
the full WMPC/WINDELS API surface 1:1 so it cannot drift from the
implementation.

## Provenance

| Source | Supplies | Pinned by |
|---|---|---|
| `backend/prisma/schema.prisma` | Type system: 700 models → object types, 73 enums, relations, scalars | `db:migrate:baseline:check` |
| `backend/docs/windels-platform.openapi.yaml` | Operation surface: 1,184 paths / 1,548 operations → 676 Query fields + 872 Mutation fields | `openapi:check` |

The OpenAPI document is itself derived from the Express router tree, so the
GraphQL schema is a two-level derivation of the live route registration —
a route added anywhere in `src/routes/` eventually fails `graphql:check` if
the SDL is not regenerated.

## Regenerate / verify

```bash
npm --prefix backend run graphql:generate   # rewrite docs/windels-platform.graphql
npm --prefix backend run graphql:check      # CI drift guard (byte-stable)
node scripts/release-gate.mjs               # criterion #13 runs graphql:check
```

## What the schema contains

- **Domain types** — every Prisma model becomes a GraphQL object type with
  its real fields and relations (the full connected graph, cycles included);
  every enum becomes a GraphQL enum.
- **Custom scalars** — `DateTime`, `JSON`, `Decimal`, `BigInt`, `Bytes` map
  Prisma's native types 1:1; resolvers own serialization.
- **Operations** — every REST operation is exactly one field, named from its
  `operationId`:
  - `GET` → `Query`, `POST/PUT/PATCH/DELETE` → `Mutation`
  - path/query parameters become typed arguments (`id: String!`)
  - a JSON request body becomes an `input: JSON` argument
  - each field's docstring carries the REST route, operationId, auth
    requirement, and an honest untyped marker when applicable

## Honest derivation rules

- Operations whose OpenAPI body/response shapes are not hand-authored
  (`x-schema-derived: false`) return the **`JSON` scalar** — the untyped gap
  is preserved in the GraphQL contract, never papered over with invented
  types. As REST schemas are hand-authored in the OpenAPI document, the SDL
  picks up typed payloads automatically on regeneration.
- Required vs optional fields come from Prisma nullability and OpenAPI
  `required` markers — nothing is guessed.
- Optional Prisma lists emit the permissive `[T]` form (DMMF cannot
  distinguish `T?[]` element nullability).

## Security model

Every field requires the platform bearer JWT unless the OpenAPI operation is
marked public. Tenant scoping is enforced **server-side** by PostgreSQL
row-level security; a GraphQL runtime must delegate to the existing service
layer (never the raw client) and should enforce max-depth/max-complexity.

## Current state

- **Schema-first contract artifact** — a future runtime wiring task
  (GraphQL endpoint + resolvers delegating to `src/services/*`) can be built
  against this SDL without changing the REST surface.
- Guarded by `tests/graphqlSchema.test.ts` (5 tests): SDL validity via
  `graphql.buildSchema`, model/enum coverage, operation-surface parity, and
  the `--check` byte-stability regression lock.
