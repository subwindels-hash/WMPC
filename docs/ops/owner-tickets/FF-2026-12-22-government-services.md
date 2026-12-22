# FF-2026-12-22 · Government Services & Payments (issue #225)

Owner-approved development exception for the Government Services & Payments
module (WMPC-native Other Services vertical, Remita first provider adapter,
sandbox-only development). Approved by the project owner's full development
directive re-issued 2026-12-22 on the dedicated feature branch
`arena/8aa2d27c-wmpc`, after the Slice 0 baseline/architecture review.
**No production credentials, production endpoints, live collections,
settlement activation, or production migrations are authorized by this
exception.** Production activation requires separate commercial, provider,
legal, security and technical approval (issue #225, Slice 6).

## Scope by slice, with surface budget

Entries in `docs/ops/feature-freeze-baseline.json` are recorded
**incrementally per slice** (this ticket is the reference), sized to the
measured deltas that actually land, so `freeze:check` stays green at every
commit. Planned totals (ceilings — a later slice needing more returns for a
decision record below):

| Slice | Models | Enums | Services | Route files | Paths | Ops | Pages |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 · Catalogue read model + directory UI | 4 | 4 | 1 | 1 | 4 | 4 | 2 |
| 2 · Remita sandbox adapter (+ catalogue sync) | 0 | 0 | 2 | 1 | 3 | 3 | 0 |
| 3 · Payment lifecycle (tx, reference, verification, notification) | 4 | 2 | 3 | 0 | 6 | 7 | 0 |
| 4 · Customer completion (receipts, history) | 2 | 1 | 1 | 0 | 4 | 5 | 2 |
| 5 · Admin, reconciliation, fees | 1 | 1 | 1 | 1 | 11 | 15 | 6 |
| **Total planned** | **11** | **8** | **8** | **3** | **28** | **34** | **10** |

## Decision record

- **Disposition:** Approved for sandbox development, slices 1–6 as scoped.
- **Accountable owner:** project owner (directive issuer).
- **Ticket:** GitHub issue #225.
- **Conditions:** provider-neutral adapter contract (Remita first); catalogue
  contents provider-sourced or administrator-managed, never fabricated;
  RRRs only from authorized provider responses; server-side verification
  only (browser return never settles); idempotent notifications;
  mismatches fail closed into durable reconciliation exceptions; tenant
  isolation + FORCE RLS on transaction tables (catalogue tables are global
  reference data — no `tenant_id`, no RLS census entry, API-mediated
  access); no WMPC service fee enabled without a commercial arrangement
  (`GovernmentServiceFee` is schema-supported but disabled by default);
  secrets only via environment/secret management, never in rows, logs,
  responses, or frontend code.
- **Follow-up owner:** implementation sessions on this branch, one slice at
  a time, each closing with the §15 evidence report on issue #225.

Review assignments per slice follow the directive (§7 admin, §5 provider,
§10 security, §12 testing). No decision is implied by silence for any
future expansion beyond the table above.
