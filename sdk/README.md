# WMPC SDKs (STEP 217 / STEP 222)

Status: ✅ DONE (2026-08-15, session 39) — closes the audit row
"SDKs (JS/TS/PHP/Python/Java/.NET): 🔴 No `sdk/` directory."

## Languages

| SDK | Runtime | Generated file | Verified by |
|---|---|---|---|
| TypeScript (`sdk/typescript`) | fetch (Node ≥ 18), zero deps | `src/operations.ts` | `tsc --noEmit` (guard test) |
| Python (`sdk/python`) | stdlib `urllib`, zero deps | `wmpc/operations.py` | `ast` parse (guard test) |
| PHP (`sdk/php`) | HTTP stream contexts, zero deps | `src/WmpcOperations.php` | structure (guard test) |
| Java (`sdk/java`) | JDK `HttpURLConnection`, zero deps | `.../WmpcOperations.java` | structure (guard test) |
| .NET (`sdk/dotnet`) | `HttpClient` + `System.Text.Json` | `src/WmpcOperations.cs` | structure (guard test) |

Each generic SDK exposes one method per REST operation of the
live router tree, named from its `operationId`.

## Local SDK release candidates

[Build, verify and upgrade the five SDKs](release/README.md) · [Generated changelog](CHANGELOG.md). No registry publication.

## Licensing v1 (development preview)

[TypeScript, PHP/WordPress, Python, Java and .NET installation clients](licensing/README.md) are separate from the generated API surface. Only the installation clients implement the signed licensing profile. Do not put owner tokens in distributed plugins.

## Derivation

Everything is derived from `backend/docs/windels-platform.openapi.yaml`
(which is itself derived from the Express router tree), by
`backend/scripts/generate-sdk.mjs`. Nothing is invented:

- path parameters become method arguments (URL-encoded at runtime);
- JSON request bodies become a body argument;
- operations whose OpenAPI shapes are not hand-authored
  (`x-schema-derived: false`) accept/return untyped values
  (`Record<string, unknown>` / `object` / `mixed` / `Object` / `object?`)
  — the untyped gap is preserved, never papered over;
- only the operations file per language is generated; each runtime is
  hand-written, committed, and reviewed.

## Auth & tenant scoping

Every client attaches `Authorization: Bearer <token>` and `X-Tenant-ID`
when configured. Tenant isolation is enforced server-side by PostgreSQL
row-level security — the SDKs never bypass it.

## Regenerate / verify

```bash
npm --prefix backend run sdk:generate   # rewrite the five operations files + GENERATED.md
npm --prefix backend run sdk:check      # CI drift guard (byte-stable)
node scripts/release-gate.mjs           # criterion #13 includes sdk:check
```

Guarded by `tests/platformSdk.test.ts` (operation-count parity per language,
TS typecheck, Python AST parse, regeneration lock).

## Honest limits

- The SDKs are contract-derived, not integration-tested: no live WMPC
  environment runs in the sandbox, so end-to-end smoke tests against a real
  deployment remain operational evidence.
- The [local licensing matrix](../docs/licensing/sdk-conformance.md) covers five native
  client runtimes. It is not evidence for a published package, a hosted
  deployment, or end-to-end behavior of every generated operation.
- As REST schemas get hand-authored in the OpenAPI document, the SDKs pick up
  typed bodies/responses automatically on regeneration.
