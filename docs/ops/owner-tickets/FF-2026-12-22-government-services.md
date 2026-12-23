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

## Slice actuals

- **Slice 1 (2026-12-22):** landed exactly on budget (4 models / 4 enums /
  1 service / 1 route file / 4 paths / 4 ops / 2 pages).
- **Slice 2 (2026-12-22):** services 3 (planned 2), route files 1,
  paths/ops 2 (planned 3), models/enums/pages 0. Decision: the extra
  service file is the provider-neutral contract module
  (`services/government/providerContract.ts`), kept separate from the
  Remita adapter so later providers (Slice 3+) implement the same
  contract without importing Remita code. Net surface stays inside the
  planned envelope (fewer paths/ops than budgeted; no new models); the
  +1 service file is recorded per-metric in the baseline as usual.
- **Slice 3 (2026-12-23):** models 4 / enums 2 / services 3 / paths 6 /
  ops 6 (budget 7 ops) / route files 0 / pages 0 — on budget. Tenant
  payment lifecycle tables (transaction, reference, verification,
  notification) ship ENABLE+FORCE with the standard tenant_isolation
  policy and join the census (879->883 enabled / 179->183 forced /
  875->879 tenant-bound). Payment writes are payer-scoped and
  idempotent; PAID is reachable only via server-side fetchStatus or
  signature-verified notifications with matching amount/currency;
  mismatches fail closed into durable verification/notification rows
  (operator queue remains Slice 5). The webhook is profile-driven
  exactly like the adapter — no Remita wire specifics were invented;
  without the operator sandbox profile every operation still fails
  closed (503 NOT_CONFIGURED) and PRODUCTION remains refused in code.
- **Slice 4 (2026-12-23):** models 2 / enums 1 / services 1 / paths 4 /
  ops 4 (budget 5 ops) / route files 0 / pages 2 — on budget. Tenant
  receipt tables (GovernmentPaymentReceipt,
  GovernmentReceiptDelivery) ship ENABLE+FORCE with the standard
  tenant_isolation policy and join the census (883->885 enabled /
  183->185 forced / 879->881 tenant-bound). A receipt is WMPC's
  confirmation of a provider-verified PAID payment — issued
  idempotently inside the settlement transaction (or lazily on
  first payer read), with durable queued/sent/failed email delivery
  attempts dispatched after commit. The agency receipt reference
  stays NULL until a provider contract supplies one (never
  fabricated), and every receipt view states the WMPC/agency
  distinction. Customer history enriches the Slice 3 list with
  receipt availability; RRR retrieval is payer-scoped by provider
  reference. No official-receipt or settlement claims are made.
- **Slice 2 sandbox posture (actual):** the adapter contains zero
  provider wire specifics (no invented endpoints, headers, field names,
  or signature compositions). Everything Remita-specific arrives via an
  operator-supplied profile (`WMPC_REMITA_PROFILE_JSON`) populated from
  Remita's official sandbox documentation at provisioning. Until then
  the provider reports NOT_CONFIGURED and every operation fails closed;
  the PRODUCTION environment is refused in code. Live sandbox discovery
  remains blocked on merchant authorization + approved docs.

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
