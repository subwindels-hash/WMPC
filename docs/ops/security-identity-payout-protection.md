# WMPC — Security, Customer Identification, Administrator Access & Payout Protection

Status: built and verified against the local PostgreSQL 17 instance
(Session 40, 2026-10-25). Live payouts and withdrawals remain switched off
until the staging checks in §10 pass.
Audience: engineering, security operations, finance operations, Super Admins.

---

## 1. What this is

Five things that must never be borrowed from each other:

| Concern | New in Session 40 | Built on |
| --- | --- | --- |
| Who a customer *is* | 6-digit Customer ID, unique username, 4-digit Security PIN rotating every 24 h | `users`, `identity_sequences`, `user_security_pins` |
| Who a staff member *is* | Super Admin / Admin / Control Admin capability matrix, enforced server-side | `roles` + `middleware/security.middleware.ts` |
| What support may do | one-time challenge, time-limited scoped administrative sessions | `support_verification_challenges`, `support_access_sessions` |
| Where money may go | unverified destination is payout-restricted until identity + ownership + review | `payout_destination_changes`, `customer_bank_accounts.payout_status` |
| What must be provable | append-only, hash-chained security audit trail | `security_audit_events` |

Nothing here duplicates the wallet, the ledger, the settlement engine or the
payment rail. Withdrawals still leave through exactly one function
(`withdrawal.service.ts → dispatchWithdrawal`), which now also runs the
destination guard immediately before the provider call.

---

## 2. The rules that never bend

1. A Customer ID and a username are how staff *find* an account, never how they
   get into one. Locating an account returns masked hints only.
2. A provider confirming that a bank account number exists is not proof of
   ownership. A changed destination is `VERIFICATION_REQUIRED` until identity
   re-authentication, ownership evidence and an authorised reviewer's decision
   are all on record.
3. A successful login is not proof of ownership of a bank account.
4. A PIN is an additional factor, never a standalone authentication. It is
   stored as a keyed HMAC plus a sealed ciphertext, is never returned by a status
   endpoint, is never in a URL, log, e-mail or analytics event, and is revealed
   only after re-authentication.
5. Hiding a button is not access control. Every restricted endpoint re-reads
   the caller's role from the database, and every denial is audited.
6. A hold freezes the specific money movement under review, not every naira the
   customer owns. Unrelated funds and unrelated withdrawals stay available
   unless there is a justified risk, a legal requirement or an authorised
   decision.
7. The audit trail records decisions, not secrets. No passwords, PINs,
   tokens, full account numbers or full card credentials.

---

## 3. Customer identifiers

### 3.1 Customer ID

* Six digits, zero-padded, unique platform-wide (`users.customer_id CHAR(6)`).
* Allocated inside the registration transaction from
  `identity_sequences('customer_id')` with `SELECT … FOR UPDATE`. Two concurrent
  sign-ups therefore serialise on the sequence row: AC-03 creates accounts
  concurrently and asserts no duplicate (and no gap in what each account
  received).
* Legacy accounts are backfilled on first read (`ensureUserIdentity`), so a
  customer who predates Session 40 gets the same identifiers the first time
  anything asks for them.

### 3.2 Username

* Chosen at registration (`registerSchema.username`, optional) or generated from
  the e-mail local part; uniqueness is enforced by the `users_username_key` and
  `users_username_lower_key` indexes, and a duplicate returns `409
  USERNAME_TAKEN` before the unique index has to fail.
* Characters: letter first, then letters, digits, `.` or `_`; 3–20 characters.
* Change policy: one change per 30 days (`USERNAME_CHANGE_COOLDOWN`, `429
  USERNAME_CHANGE_COOLDOWN`), audited (`USERNAME_CHANGED`) and announced to the
  owner by in-app + e-mail.

### 3.3 Security PIN

| Property | Implementation |
| --- | --- |
| Generation | CSPRNG (`crypto.randomInt`), never sequential, never derived from user data |
| Storage | `pin_hmac` (HMAC-SHA256 bound to the user id) + `pin_ciphertext` (`v1:` AES-256-GCM, key from `SECRETS_MASTER_KEY`) |
| Rotation | every 24 h (`PIN_TTL_HOURS`); `rotatePinIfDue` on read, `sweepPinRotations` on the worker |
| Previous PIN | invalidated at rotation; a stale PIN fails verification |
| Reveal | `POST /account-security/pin/reveal` with a `VIEW_SECURITY_PIN` step-up token; max 10 reveals/hour; audited |
| Abuse | 5 wrong attempts → 30-minute lockout (`PIN_LOCKED`), every failure audited, no hint about the correct value |
| Channels | never in URLs, logs, analytics, e-mail or admin dashboards — the rotation notice carries only the expiry |
| Offline / mobile | the PIN is server-issued and server-verified; `mobile/` renders the same statuses from the same payload, so an offline client shows "Unknown until synced", never a locally invented PIN |

`announcePinRotation` sends the rotation notice on `IN_APP` + `EMAIL`. The PIN
itself is not in the message.

---

## 4. Administrator access

### 4.1 Roles and capabilities

`ROLE_CAPABILITIES` in `src/middleware/security.middleware.ts`:

| Capability | SUPER_ADMIN | ADMIN | CONTROL_ADMIN |
| --- | :-: | :-: | :-: |
| `security.review.view` | ✓ | ✓ | ✓ |
| `security.audit.view` / `audit.verify` | ✓ | ✓ | ✓ |
| `security.destination.decide` | ✓ | ✓ | — |
| `security.hold.decide` | ✓ | ✓ | — |
| `security.support.verify` | ✓ | ✓ | — |
| `security.support.session.start/approve/revoke` | ✓ | ✓ | — |
| `security.withdrawal.review` | ✓ | ✓ | — |
| `security.role.manage` | ✓ | — | — |

`CONTROL_ADMIN` is the oversight role: it sees everything and decides nothing
financial (segregation of duties, asserted by AC-04). `requireCapability`
re-reads the role from the database on every request, so a stale JWT cannot
grant a capability the account no longer has, and a denial writes a
`CAPABILITY_DENIED` row attributed to the actor.

Role assignment (`POST /security-review/staff/role`) is SUPER_ADMIN-only,
refuses self-changes, is audited (`STAFF_ROLE_ASSIGNED`) and notifies the target.

### 4.2 Support verification

1. `POST /security-review/support/locate` — Customer ID and/or username →
   masked hints (`found`, masked e-mail/phone). Never an access grant.
2. `POST /security-review/support/challenges` — sends a one-time code to the
   customer's verified channel; TTL 5 minutes, 5 attempts, stored as an HMAC.
   The code is never returned in the API response (asserted by AC-05).
3. `POST /security-review/support/challenges/:uid/verify` — records the outcome,
   agent, case, timestamp. Verification is an atomic `PENDING` → `VERIFIED`
   transition; concurrent incorrect attempts are counted once each. Replay →
   `409 CHALLENGE_ALREADY_USED`; expiry → `410 CHALLENGE_EXPIRED`; attempts
   exhausted → `429` (AC-12). Suspicious verifications raise a staff alert.
   PIN-alternative challenges retain their own purpose and cannot authorize
   administrative account assistance.

### 4.3 Administrative account sessions

* Requires: documented reason (≥ 20 chars), a case/ticket reference, a verified
  `ACCOUNT_VERIFICATION` challenge, and a `SUPPORT_SESSION_START` step-up token.
* Session creation atomically consumes that challenge (`CONSUMED` with a
  consumption timestamp), links its ID to the new session, and creates the
  session in one transaction. A challenge cannot open multiple sessions; a
  failed session write rolls back consumption.
* Scope is explicit (`PROFILE`, `ORDERS`, `TRANSACTIONS`, `PAYOUTS`,
  `SECURITY_EVENTS`); a read outside the scope returns `403 SCOPE_DENIED`.
* TTL 15 minutes by default, 30 maximum; `expireStaleSupportSessions` closes
  stragglers.
* A second, different administrator is required when the target has money in
  motion (`428 SECOND_APPROVAL_REQUIRED`, self-approval → `403
  SEGREGATION_OF_DUTIES`).
* Inside a session, these are refused outright
  (`403 BLOCKED_DURING_SUPPORT_SESSION`): change password, change Security PIN,
  view Security PIN, change recovery factor, change payout destination, initiate
  withdrawal, approve hold, release payment, transfer funds. The gift-card
  routes additionally run `guardSupportSession(...)` on the bank-account and
  withdrawal endpoints.
* Every session is labelled as administrative, recorded on create / each scoped
  read (`SUPPORT_SESSION_ACCESSED`) / end, and terminated immediately by the
  revoke endpoint, which triggers an independent audit review flag.
* Staff/administrator accounts can never be the target of assistance
  (`403 STAFF_ACCOUNT_PROTECTED`) — there is no "log in as any user".

---

## 5. Payout destination protection

### 5.1 First destination vs change

| Case | Outcome |
| --- | --- |
| First destination, LOW risk | `VERIFIED` immediately (provider resolution already confirmed the beneficiary) |
| First destination, HIGH risk | `VERIFICATION_REQUIRED` + review |
| Any later change | `VERIFICATION_REQUIRED`, account `payout_status = VERIFICATION_REQUIRED`, `DESTINATION` hold opened, owner notified |

### 5.2 Risk flags

`ACCOUNT_NAME_MISMATCH`, `COUNTRY_MISMATCH`, `NEW_ACCOUNT` (< 24 h old),
`RECENT_SECURITY_FRICTION`, `REPEATED_DESTINATION_CHANGES`. Any HIGH flag sets
`requires_second_approval`.

### 5.3 What a change requires before it is released

```
request ──► VERIFICATION_REQUIRED ──► identity re-authenticated (step-up)
                                   ──► ownership evidence (provider resolution /
                                       statement / callback / manual evidence)
                                   ──► PENDING_SECURITY_REVIEW
                                   ──► authorised reviewer decision (+ second
                                       approver when high risk)
                                   ──► APPROVED → account VERIFIED, becomes
                                       default, DESTINATION holds released,
                                       queued PENDING withdrawals approved
```

* Re-submitting the same change reuses the open case (`reused: true`) — it
  never creates a fresh chance at approval (AC-07).
* `REJECT` → account `RESTRICTED`, safe correction/appeal notice.
* `ESCALATE` → `ESCALATED` + second approval requirement + staff alert.
* The reviewer can never be the account owner (`SELF_REVIEW_FORBIDDEN`), and a
  `CONTROL_ADMIN` can never decide at all.

### 5.4 Blocking at the execution layer (the critical one)

`dispatchWithdrawal` runs `evaluateDestinationEligibility` in a fresh read
immediately before `adapter.initiateTransfer`:

* unverified / restricted destination, or an unresolved change case → the row
  is marked `provider_status = DESTINATION_UNVERIFIED`,
  `destination_guard_status = BLOCKED`, the block is audited
  (`PAYOUT_DESTINATION_BLOCKED`) and the provider is never called
  (`provider_transfer_code` stays `NULL`, asserted by AC-08).
* The guard runs on the same code path for queued and retried transfers, so a
  restriction applied after the request was created still blocks it.
* Vendor settlement accounts get the equivalent gate
  (`assertVendorDestinationEligible`) before the vendor transfer instruction.

### 5.5 Holds

`payment_holds` records subject (`WITHDRAWAL`, `PAYOUT`, `DESTINATION`,
`REDEMPTION`), amount, reason code (`DESTINATION_CHANGE`, `SUSPICIOUS_LOGIN`,
`IDENTITY_FAILURE`, `FRAUD_ALERT`, `COMPLIANCE`, `DISPUTE`, `UNUSUAL_ACTIVITY`),
risk level, case reference and the full review history. Trigger sources:
destination change, suspicious login/takeover, failed identity verification,
fraud/compliance/dispute signals, or an explicit admin trigger. Release requires
a documented reason (≥ 10 chars) and, for high-risk subjects, a second approver.
The owner is notified on a secure registered channel with masked details.

---

## 6. API surface

Owner-scoped (`authenticate` only, never a target user id in the body):

| Method & path | Notes |
| --- | --- |
| `GET /api/v1/account-security/me` | Customer ID + username + change eligibility |
| `POST /api/v1/account-security/username` | 30-day cooldown, audited, notified |
| `GET /api/v1/account-security/status` | one payload for web and mobile |
| `POST /api/v1/account-security/step-up` | password (+ TOTP) → purpose-bound token, 10 min |
| `GET /api/v1/account-security/pin` | status only — never the PIN |
| `POST /api/v1/account-security/pin/reveal` | requires `VIEW_SECURITY_PIN` step-up; rate limited |
| `POST /api/v1/account-security/pin/verify` | additional factor only |
| `GET /api/v1/account-security/payout-destinations[/:uid]` | masked destinations + cases |
| `POST …/:uid/verify-identity` | step-up re-authentication |
| `POST …/:uid/verify-ownership` | evidence for review |

Staff (`requireCapability` on every route):

| Method & path | Capability |
| --- | --- |
| `GET /api/v1/security-review` | `security.review.view` |
| `GET /api/v1/security-review/holds` | `security.review.view` |
| `GET /api/v1/security-review/audit`, `POST …/audit/verify` | `security.audit.view` / `.verify` |
| `POST /api/v1/security-review/destinations/:uid/decision` | `security.destination.decide` |
| `POST /api/v1/security-review/holds/:uid/decision` | `security.hold.decide` |
| `POST /api/v1/security-review/protection/trigger` | `security.hold.decide` |
| `POST /api/v1/security-review/support/locate\|challenges\|challenges/:uid/verify` | `security.support.verify` |
| `POST /api/v1/security-review/support/sessions` | `.session.start` + `SUPPORT_SESSION_START` step-up |
| `GET /api/v1/security-review/support/sessions` | `security.review.view` |
| `GET /api/v1/security-review/support/sessions/account/:area` | `security.review.view` + valid support session token |
| `POST /api/v1/security-review/support/sessions/:uid/end` | `.session.revoke` |
| `POST /api/v1/security-review/staff/role` | `security.role.manage` (SUPER_ADMIN) |

### Error codes

`PAYOUT_DESTINATION_UNVERIFIED` (423) · `DESTINATION_CHANGE_NOT_READY` (409) ·
`SECOND_APPROVAL_REQUIRED` (428) · `SEGREGATION_OF_DUTIES` (403) ·
`SELF_REVIEW_FORBIDDEN` (403) · `SUPPORT_CHALLENGE_REQUIRED` (401) ·
`CHALLENGE_EXPIRED` (410) · `CHALLENGE_ALREADY_USED` (409) ·
`CHALLENGE_ATTEMPTS_EXHAUSTED` (429) · `BLOCKED_DURING_SUPPORT_SESSION` (403) ·
`USERNAME_CHANGE_COOLDOWN` (429) · `USERNAME_TAKEN` (409) ·
`CAPABILITY_REQUIRED` (403) · `STEP_UP_REQUIRED` (401) ·
`SUPPORT_SESSION_MISMATCH` (403) · `SCOPE_DENIED` (403).

---

## 7. Immutable audit trail

`security_audit_events` is append-only (`security_audit_events_immutable`
trigger blocks `UPDATE`/`DELETE`) and hash-chained: each row stores
`previous_hash` and `entry_hash = sha256(canonical entry)`. `metadata` keys are
sorted recursively before hashing, because JSONB does not preserve key order
and a nested object would otherwise produce a false tamper alarm.

Recorded: actor (type/id/role/session), target (type/id/Customer ID/username),
action, outcome, reason, case reference, approval status, request/transaction
reference, destination change, IP and user agent. Never recorded: passwords,
PINs, tokens, full account numbers, card credentials.

`POST /security-review/audit/verify` replays the chain and returns
`{ intact, brokenAt, checked }`.

Two properties are enforced in the writer, and both were verified live:

* appends are serialised by `pg_advisory_xact_lock` so the chain cannot fork;
* the chain tail is read with the platform bypass, because under tenant RLS a
  tenant-scoped writer could not see other tenants' rows, read a stale tail and
  fork the chain (reproduced and fixed in Session 40 — see §9).

---

## 8. Web and mobile

| Surface | Path |
| --- | --- |
| Super Admin review center | `frontend/src/app/dashboard/super-admin/security` |
| Admin review center | `frontend/src/app/dashboard/admin/security` |
| Customer security center | `frontend/src/app/dashboard/security` |
| Shared component | `frontend/src/components/security/SecurityReviewCenter.tsx` |
| Mobile security center | `mobile/src/screens/account/AccountSecurityScreen.tsx` |
| Status vocabulary | `frontend/src/lib/securityStatus.ts`, `mobile/src/lib/securityStatus.ts` (identical tables; asserted by AC-11) |

Statuses rendered identically on both clients: Verification Required,
Pending Security Review, Destination Unverified, Approved,
Rejected (plus `RESTRICTED`, `UNVERIFIED`, `VERIFIED`, `RELEASED`,
`ESCALATED`, `PENDING_APPROVAL`, `ACTIVE`, `LOCKED`, `EXPIRED`, `MISSING`).
Filters: date range, account type, Customer ID, username, risk level, payout
status, case status.

---

## 9. Verification evidence

Database: fresh local PostgreSQL 17.10 (`wmpc_local`, port 55433) — 113
migrations applied from zero.

```
WMPC_RUN_DB_TESTS=1 node --env-file=.env.local \
  ./node_modules/vitest/vitest.mjs run \
  tests/securityIdentityDb.test.ts tests/payoutProtectionDb.test.ts

✓ tests/securityIdentityDb.test.ts (7 tests)
✓ tests/payoutProtectionDb.test.ts (7 tests)
Test Files  2 passed (2)
     Tests  14 passed (14)
```

### Acceptance-criteria map

| AC | Requirement | Test |
| --- | --- | --- |
| AC-01 | every eligible new account gets a unique 6-digit Customer ID + username | `securityIdentityDb` › AC-01 |
| AC-02 | PIN rotates every 24 h and invalidates the previous one | `securityIdentityDb` › AC-02 |
| AC-03 | concurrent creation cannot duplicate Customer IDs | `securityIdentityDb` › AC-03 |
| AC-04 | unauthorised roles blocked from restricted data and actions | `payoutProtectionDb` › AC-04 |
| AC-05 | support sessions time-limited, restricted, audited | `payoutProtectionDb` › AC-05 |
| AC-06 | no admin can read a password or a reusable PIN | `securityIdentityDb` › AC-06 |
| AC-07 | every destination change notifies the owner + opens verification | `payoutProtectionDb` › AC-07 |
| AC-08 | payouts to an unverified destination blocked at the execution layer | `payoutProtectionDb` › AC-08 |
| AC-09 | review + second approval cannot be bypassed through the API | `payoutProtectionDb` › AC-09 |
| AC-10 | failed verification / suspicious activity triggers protections | `securityIdentityDb` › AC-10 |
| AC-11 | web and mobile show consistent statuses | `payoutProtectionDb` › AC-11 |
| AC-12 | concurrency, expired challenges, replay, permission bypass, provider failure, duplicate payout | `payoutProtectionDb` › AC-12 |

Additional tests in the same suites: controlled username change + cooldown +
masked staff lookup, legacy identifier backfill on first read.

### A note on 4-digit secrets in assertions

`AC-06`/`AC-10` originally tested "the PIN never appears in the audit trail"
with a whole-payload substring match. A four-digit string occurs inside a
64-character hex hash by chance roughly once every two entries, so that test
failed for the *right* system and the *wrong* reason. The assertions now check
the values the trail can actually carry (action, outcome, reason, case, target,
metadata) — which is the real invariant — and keep the whole-payload check for
the password, where a coincidence is impossible.

### Defects found and fixed during verification

1. `vendor_profiles.cover_image_url` was in `schema.prisma` but in no
   migration. Prisma selects every scalar of a related model, so registration
   (`user.create({ include: { vendor_profile } })`) failed on a database built
   from the migrations with `P2022 column vendor_profiles.cover_image_url does
   not exist`. Fixed by the additive, idempotent migration
   `20261025170000_schema_drift_repair_vendor_profiles`.
2. The audit hash chain could fork. A tenant-scoped writer and a
   tenant-less writer both chained onto the same predecessor, because tenant RLS
   hid the other tenant's rows from the "read the tail" step even though the
   advisory lock serialised the appends. Fixed by reading/appending under the
   platform bypass while still storing the real `tenant_id`.
3. Nested `metadata` keys were not canonically sorted before hashing, so a
   JSONB round-trip could have produced a false tamper alarm. Now sorted
   recursively.
4. `CONTROL_ADMIN` could reach `decideDestinationChange` far enough to get a
   404 instead of a 403. Oversight roles are now rejected before any lookup.
5. The destination guard ran after the funding check, so an unverified
   destination could be reported as "funding unavailable". The guard now runs
   first, at the exact point of no return, and records its block.
6. The session helper self-deadlocked on legacy accounts. `issueSessionForUser`
   (OAuth/code sign-in) calls `ensureUserIdentity` *after* updating the user's
   `last_login_at` in its own transaction. The first version of
   `ensureUserIdentity` always opened a NEW transaction, so it waited on the
   outer transaction's uncommitted row until Prisma's 15-second interactive
   transaction timeout killed it: every first sign-in for an account without
   identifiers failed (`P2028 Transaction API error: … expired`). It now accepts
   the caller's transaction. Found by the auth-provider suite.
7. Two risk counters trusted a recycled numeric id. The
   `RECENT_SECURITY_FRICTION` flag and the PIN-view rate limit both counted
   audit rows by id alone. Because the audit trail is append-only and outlives
   the account, an id that later belongs to a different account inherited its
   predecessor's failed logins, PIN lockouts and PIN reveals — which put a
   brand-new customer's *first* payout destination into HIGH risk with no
   customer action at all. Both windows now also start at the account's
   creation time (`users.created_at`), so no account can inherit friction it
   could not have caused. Found by running the Session 39 withdrawal suite
   and the Session 40 suites against the same database.
8. The OpenAPI contract had drifted, so `backend/docs/windels-platform.openapi.yaml`
   no longer matched the routes (the frontend-contract guard listed 21 frontend
   calls that "do not exist"; 16 predated this session). Regenerated with
   `node scripts/generate-openapi.mjs` — 1,516 paths / 1,924 operations.
9. The route-reachability sweep policed helpers, not handlers. It flagged
   two exported masking utilities in `giftCardStore.controller.ts` as
   unreachable "endpoints" (pre-existing). The sweep now identifies handlers by
   signature (first parameter is an Express `Request`), so real orphans still
   fail while utility exports do not.


---

## 10. Deployment checklist (staging → production)

1. `node scripts/generate-client.mjs` (offline WASM) — 766 models, schema valid.
2. Apply migrations in order: `20261025160000_security_identity_payout_protection`
   then `20261025170000_schema_drift_repair_vendor_profiles`. Both are additive;
   the first also backfills identifiers for existing rows and installs the
   `security_audit_events` immutability trigger and FORCE-RLS on the six new
   tables.
3. Set `SECRETS_MASTER_KEY` (PIN sealing) and keep `JWT_ACCESS_SECRET` stable —
   step-up tokens are domain-separated from it (`…::step-up-v1`).
4. Run the two acceptance suites against staging with
   `WMPC_RUN_DB_TESTS=1`.
5. Confirm the PIN sweep job is scheduled (`sweepPinRotations`,
   `backfillMissingPins`) and the support-session expiry sweep
   (`expireStaleSupportSessions`).
6. Verify the review center loads for SUPER_ADMIN/ADMIN and that CONTROL_ADMIN
   receives `403 CAPABILITY_REQUIRED` on a decision endpoint.
7. Do not enable live payouts or withdrawals until funding arrangement,
   provider permissions, webhook security and payout reconciliation are verified
   (unchanged from Sessions 38–39). The destination guard is a blocker, not a
   release: it can only make payouts *less* likely, never more.

### Operational rules

* A rejected destination stays blocked; the customer is told why and offered the
  safe correction/appeal path. Never re-open a rejected case by re-submitting
  the same account — a new change request needs fresh evidence.
* Never release a hold without a documented reason; high-risk subjects need a
  second approver who is not the first.
* Never treat "the provider accepted the transfer" as the end of the story: the
  withdrawal is complete only after provider confirmation, and the destination
  guard is re-checked at dispatch, not at request time.
* Rotate `SECRETS_MASTER_KEY` only with a migration plan for sealed PINs —
  `key_version` is stored per row.
