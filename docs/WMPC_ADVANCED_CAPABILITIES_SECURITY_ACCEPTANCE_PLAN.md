# WMPC Advanced Capabilities — Security & Acceptance Plan

**Review document only; no implementation authorization.** This plan proposes evidence needed to assess the ten capability areas. It does not claim any listed control is deployed or effective merely because a relevant source file/test exists.

## 1. Security assessment by threat scenario

| Threat / failure | Existing controls to inspect (not presumed sufficient) | Required proof and proposed acceptance |
|---|---|---|
| Cross-tenant seller/admin reads or writes another seller's product, license or case | tenant middleware/database context, RLS migrations, route auth/RBAC, seller ownership checks | API negative tests for each action; DB RLS tests under runtime role; guessed IDs across tenants denied; audit event does not leak sensitive payload. |
| Seller closure removes a customer's valid entitlement or silently grants perpetual rights | central license decision/renewal/activation and order snapshots; seller lifecycle | test closure/suspension, abandonment, active/expired support/update term, refund/chargeback, fraud/security revocation separately. Rights follow approved contract; no blanket allow or blanket revoke. |
| Admin or support user accesses seller IP without authorized purpose | admin roles, licensing permissions, support access sessions, audit trail | least-privilege matrix, step-up for sensitive action, purpose/reason recorded, deny-by-default test, access reviewed and retained. No unrestricted artifact browsing. |
| IP complaint is fraudulent, incomplete, or mishandled | identity verification, moderation, security reports/incidents, appeals/audit | validate reporter identity/evidence handling policy; notice/counter-notice/appeal workflow tests; no irreversible deletion without policy/legal process; preserve chain of custody. |
| Product backup is mistaken for redistribution license | backup/recovery, escrow, product version and license models | distinct contract authorization and recovery conditions; technical access cannot itself publish/distribute; dual approval and recipient/use scope tested. |
| Malicious package escapes scanning or executes in host | upload middleware, private storage, malware scanner, release pipeline | archive bomb/path traversal/polyglot tests; isolated scanner and QA runner; no production secrets/host mounts; fail-closed gate; quarantine inaccessible publicly. |
| Artifact/version substituted after scan or signature | checksum, signed manifest, storage and download code | immutable digest ties upload→scan→release→download; tamper test denies publish/download; verify key rotation and signature failure behavior. |
| Direct URL bypasses entitlement (especially legacy digital products) | managed licensing uses download grants/private storage; legacy `digitalProduct.service.ts::resolveDownload` returns stored `DigitalProduct.file_url` after an access check | Verify the returned URL is private/short-lived and cannot be fetched directly after access revocation/expiry; test stale, cross-customer and guessed URLs. The source review did not establish legacy URL ACL/expiry, so no no-bypass claim is made. Audit grant consumption/idempotency for managed releases. |
| Partner key leaks, exceeds scope/quota or remains active after revocation | API key/gateway/lifecycle/usage services | secret never returned/logged after issuance; hashed/encrypted storage review; scope enforcement per route; quota boundary/concurrency tests; revoke/rotate invalidates; audit actor and key ID only. |
| Forged/replayed webhook triggers action | webhook endpoint/delivery, inbound event/idempotency services | signature verification, timestamp/replay window, constant-time comparison where appropriate, idempotent event receipt, retries and dead-letter policy tested. |
| BI misstates revenue/liability or leaks personal data | orders, commissions, refunds, settlements, license observations, analytics access | reconcile fixtures: gross sales, commissions, refunds, tax/fees, net and outstanding liabilities separately; unknown/incomplete source is labeled; tenant/role filters and export audit. |
| Audit or evidence can be changed/deleted without detection | `AuditLog`, `SecurityAuditEvent`, admin audit, DB privileges | append-only/immutability and privilege tests, retention/backup verification, access event audit, tamper alert; no sensitive tokens or raw IP archive beyond approved need. |
| API-key metadata crosses tenant boundaries | `apiKey.routes.ts`, `apiKey.service.ts`, controller projection and `apiKeyExposureD25.test.ts` | Existing router is admin-role-gated and response allow-listed, but the D-25 test explicitly leaves cross-tenant metadata visibility uncovered because service reads use a SUPER_ADMIN platform context. Verify intended platform-wide policy; otherwise scope reads to tenant and add cross-tenant negative tests before calling partner key management safe. |
| Backup/recovery restores unauthorized or stale data, or a non-admin can trigger a restore preflight | `backupRecovery.service.ts`, `backupRecovery.routes.ts`, DR procedures | Initial review found the restore-preflight route lacked a route-level admin-role guard. The approved narrow change now requires ADMIN or SUPER_ADMIN, with route tests for anonymous/CUSTOMER/VENDOR denial and ADMIN access. The service performs a preflight record and updates backup status (it does not restore bytes). Tenant/RLS integration and a real isolated restore remain unverified; separately verify artifact/entitlement integrity, RPO/RTO, approval and post-restore access review. |
| Vulnerability report exposes customer/product data or patch is unverified | `SecurityReport`, `IncidentCase`, notification, product release | private intake, researcher access constraints, severity/embargo policy, seller notification/patch state, customer notification threshold, regression and signed patch verification. |

## 2. Required control evidence before any release claim

- **Identity/authorization:** route-by-route authentication, tenant ownership, role and fine-grained permission mapping; negative authorization tests.
- **Entitlements:** server-side checks on every license check/download/update path, exact purchased-version default and update-window enforcement; no direct storage bypass.
- **Financial integrity:** existing ledger/order/refund/commission paths only; idempotency, reconciliation and immutable historical records. No real transactions in this scope.
- **Artifact security:** private storage, quarantine, isolated scan/test, checksums/signatures, release provenance and safe key handling. Local multipart uploads now scan before persistence; test coverage is focused on that storage engine, not a full route inventory or deployed scanner isolation.
- **Secrets:** API credential redaction, safe storage, scoped use, rotation/revocation, rate limiting, webhook verification.
- **Audit:** actor/tenant/purpose/resource/time/correlation, immutable or tamper-evident storage, retention, restricted readers and operational review.
- **IP/privacy:** data minimization, evidence access control, legal hold and retention/deletion policy, explicit authorization before recovery or redistribution.
- **Operations:** monitored queue failures, scanner/test runner health, alert delivery, backup integrity, recovery approvals and incident runbooks.

## 3. Test and verification matrix

| Test layer | Required coverage | Evidence standard |
|---|---|---|
| Unit | rights/policy transitions, scope/quotas, validation, signatures, metric arithmetic, idempotency | Run result tied to exact commit and environment; assertions include deny/error cases. |
| Integration/API | authenticated and unauthorized paths, tenant isolation, API schema/errors, rate limits, webhook signature/replay, notification dispatch | Exercise actual router → middleware → service → database/queue adapter; mocks clearly labeled. |
| Database/migrations | relationship/index constraints, RLS, backfill preservation, upgrade and rollback/forward-fix on disposable PostgreSQL | No production DB; capture applied migration list and before/after historical invariants. |
| Browser E2E | seller exit, customer entitlement/download, complaint/appeal, vulnerability report/patch, API key lifecycle, admin governance | Browser actions must be observed reaching server behavior; UI rendering alone is insufficient. |
| Financial regression | purchase/refund/commission/ledger invariants on fixtures or sandbox only | No live payment; reconcile exact amounts and prove no duplicate ledger/commission. |
| Security | cross-tenant, IDOR, privilege escalation, upload traversal/bomb, malware positive, direct URL, secret leakage, replay, abuse/rate limit | Negative test must prove denial and appropriate audit; no test against production. |
| Operational | queue retries/dead letters, scanner unavailable, storage failure, restore, backup integrity, alerts/DR | Record runbook, RPO/RTO, operator authorization, and successful restoration rehearsal. |
| Regression | existing marketplace, order, license, activation, updates, refunds/disputes, seller and API suites | Baseline before/after, all failures classified; skipped tests are not passes. |

## 4. Acceptance scenarios (minimum)

1. **Seller exits:** block new sales as appropriate; customer retains only rights warranted by existing contract/policy; active update/support terms remain bounded; open tickets are assigned or closed under policy; notifications and exit history are recorded; no IP ownership transfer occurs automatically.
2. **Customer purchases:** recorded order binds to the correct purchased release; exact purchased version remains accessible under default policy; an unauthorized newer update is denied; a valid active update entitlement permits only eligible signed, non-withdrawn releases.
3. **Seller ownership evidence:** insufficient/invalid distribution authorization blocks publishing or routes to reviewed restriction; complaint evidence is access-controlled; seller response and appeal are possible; decisions are auditable.
4. **Vulnerability report:** intake creates private incident; severity triage and seller notice are tracked; patched release goes through normal scan/signature/publish checks; customer notice follows approved severity policy.
5. **Product unavailable/recovery:** trigger alone does not authorize disclosure; approved custodian and contract condition required; recovered artifact digest validated; only authorized customers/recipients receive entitled access; full audit record retained.
6. **Purchase protection:** failed download gets bounded retry/recovery; duplicate purchase does not duplicate entitlements/commission; dispute/refund uses existing engines; customer replacement/refund outcome is auditable.
7. **API partner:** scope-limited request works; out-of-scope request is denied; quota is enforced under concurrency; revoked credential fails immediately; webhook signature/replay handling is verified.
8. **Administrator:** authorized and scoped action succeeds with reason and audit; unauthorized role/tenant/action is denied and safely logged; no hidden broad access to seller source files.
9. **BI:** sample dataset totals reconcile across orders/commission/refunds/settlements; output labels gross, commission, refunds, net and liabilities distinctly; incomplete data is visibly incomplete.
10. **DR/security operations:** backup is restored in isolated environment; artifact and entitlement integrity checks pass; RPO/RTO measured; restore authorization and audit confirmed.

## 5. Monitoring, retention and incident response

Design operational signals for scan/QA queue age and failures, quarantine backlog, signature failures, download denial/bypass attempts, API quota abuse, webhook verification/retry/dead-letter rates, license decision anomalies, seller-exit workflow backlog, vulnerability SLA, audit-write failures, backup freshness and restore success. Alerts must route to an accountable on-call owner and have tested runbooks; do not log secrets, license keys, package contents or complaint evidence unnecessarily.

Retention must be purpose-based and approved for purchase/license records, security reports, IP evidence, API usage, audit events, package backups and test outputs. Apply legal holds explicitly, control exports, and verify deletion does not erase legally required financial/audit history or violate customer rights.

## 6. Dependency posture observed during authorized build

`npm ci` completed from the existing backend lockfile without changing dependency declarations. Its install audit reported 24 vulnerabilities (13 moderate, 10 high, 1 critical) across the full dependency tree. A subsequent `npm audit --omit=dev --json` reported 14 production-tree advisories (8 high, 6 moderate; no critical in that subset), including findings in Prisma config/effect, `exceljs` transitive archiving/unzipper dependencies, and Socket.IO/Engine.IO/`ws`. No `npm audit fix` or version change was applied: suggested fixes include major-version changes and require compatibility tests and explicit review. This is a supply-chain remediation backlog item and must be resolved/accepted through existing security change control before any production release claim.

## 7. Production and approval boundary

All tests use local, disposable or approved staging resources. No payment activation, production migration, data modification, deployment or production certification change is authorized. Repository production status remains `NOT_PRODUCTION_CERTIFIED`. Passing tests do not equal production certification; formal operations, compliance and executive approvals remain governed by existing release controls.
