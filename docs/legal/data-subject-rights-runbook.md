# Data Subject Rights Runbook

**Status:** implemented and unit-tested. **Not** certified — see [Known gaps](#known-gaps).
**Scope:** GDPR Arts. 15, 17 and 20; Nigeria Data Protection Act 2023 ss. 34–37.
**Owner:** platform compliance.

---

## What was actually there before

The platform had a privacy-request inbox, a data-request inbox, a consent
ledger and a legal-document acceptance trail. What it did not have was any
code that changed a person's data when they asked.

| Claimed capability | What the code did |
| --- | --- |
| `completePrivacyRequest` | Set `status = COMPLETED` and stored whatever `data` the caller passed. |
| `fulfillDataRequest` | Set `status = COMPLETED` and recorded the admin id. |
| `exportUserData` | Returned 7 hand-picked tables, each capped at `take: 500`. |
| Right to erasure | Did not exist. |

The schema holds **120 tables containing personal data**. The export named
seven of them, so roughly **94% of what the platform knows about a person was
missing from their own subject access response**, and the row caps truncated
what remained without saying so. An `ERASE` request could be closed as
fulfilled while every row survived — leaving a tidy database record of
compliance that had never happened.

This is the same shape as earlier phases: the platform shipped a *feature
about* a quality attribute (compliance records for merchants) without applying
the attribute to itself.

---

## What now exists

### 1. A registry, not a shortlist

`backend/src/services/dataSubjectRights.service.ts` classifies **every one of
the 120 tables** with a disposition and the legal reason for it.

| Disposition | Tables | Meaning |
| --- | ---: | --- |
| `ERASE` | 60 | Deleted outright; no retention duty. |
| `ANONYMISE` | 35 | Record kept, person severed from it. |
| `RETAIN` | 25 | Kept and identifiable, under legal obligation or legitimate interest. |

Each group states its basis in law. The interesting decisions:

- **Financial and tax records are anonymised, never deleted.** Nigerian tax
  law and CAMA record-keeping duties require them; GDPR Art. 17(3)(b) exempts
  erasure where processing is necessary for a legal obligation. The
  transaction survives; the person is severed from it.
- **Fraud, AML and sanctions material is retained *and withheld from the
  export*.** Disclosing a suspicious-activity report to its subject is
  unlawful tipping-off, and returning fraud heuristics to the person they
  scored teaches evasion. GDPR Art. 23 permits this restriction.
- **Audit logs are retained.** An audit trail the subject can delete is not
  an audit trail. They *are* exported — the subject is entitled to know what
  was recorded about them.
- **Consent and request records are retained.** Erasing them would destroy
  the evidence that the platform honoured the very request being made.
- **Published content is anonymised, not deleted.** Deleting reviews and
  answers would silently rewrite ratings and break threads other people
  relied on.
- **Credentials are deleted first and never exported.** A subject access
  response must not become a credential dump.

### 2. Erasure that runs in the right order

`eraseUserData` destroys credentials before anything else. Erasure spans 120
tables; a live session during that window can keep writing new personal data
behind the process trying to remove it. The whole thing is one transaction, so
a failure cannot leave a person half-erased — a state in which they are
neither a customer nor gone, and which no later request can describe.

Anonymisation is achieved mainly by scrubbing the identity record the retained
rows point at, rather than rewriting 35 tables. Only the five tables that
copy personal data inline (`DENORMALISED_PERSONAL_COLUMNS`) are touched
directly. The replacement email is derived from the surrogate key, never from
the original address: hashing the old email would leave a rainbow-table route
back to the person.

### 3. Fulfilment is a consequence of the work

`fulfillDataRequest` and `completePrivacyRequest` now run the erasure or
assemble the export *first*, and only a successful run closes the request. A
failure leaves it open, which is the honest state. The stored receipt is what
the work produced; a manual override is merged **onto** it, so a free-text
note can never overwrite the machine record.

Requests are also idempotent-safe: completing an already-completed request
returns `409 ALREADY_COMPLETED` rather than re-running an erasure.

### 4. A gate, so the registry cannot rot

`npm run privacy:check` (`backend/scripts/validate-personal-data-registry.mjs`,
wired into the CI **Backend gates** job) parses `schema.prisma`, finds every
model with a direct personal-data field, and fails if any is unclassified —
or if a registry entry refers to a table that no longer exists.

Adding a table that stores personal data now breaks the build until someone
states what happens to it when a person asks to be forgotten. That is a
cheaper moment to decide than a regulator's deadline. The gate was verified by
removing one table from the registry and confirming a non-zero exit.

### 5. Tests

`backend/tests/dataSubjectRights.test.ts` — 20 tests asserting the registry
covers the schema, that financial records are never erased, that suspicion
reports are never exported, that credentials go first, that the receipt
discloses what was *kept* as well as what was removed, and that fulfilment
still calls the erasure and export paths.

---

## Reachability: the honest caveat

Six tables hold personal data with **no path from a user id at all** —
`warehouses`, `suppliers`, `gift_card_authorizations`, and three audit tables
reached by actor columns. They are listed in `TABLE_LINKS` as `null` and
surfaced in every receipt under `manualReview`, because *"we cannot reach it
automatically"* and *"it does not exist"* must not look the same to whoever
signs off a rights request.

A rights request against a person with supplier or warehouse records requires
a human check of those six tables.

---

## Known gaps

These are open, and listed so the status above stays truthful.

1. **Not exercised against a live database.** The registry, planning and
   ordering logic are unit-tested; `buildSubjectAccessExport` and
   `eraseUserData` issue raw SQL that has not yet been run end-to-end against
   the embedded Postgres fixture with seeded personal data. Until that exists,
   treat erasure as implemented-but-unproven.
2. **Indirect personal data is out of scope.** The registry covers tables with
   a *direct* personal field. Rows reachable only through a parent (an order
   item under an order) are not separately classified; they are covered in
   practice by the parent's disposition, but nothing enforces that.
3. **No retention-period enforcement.** The registry says what happens on
   request. It does not yet expire data that has simply aged out — the
   existing `evaluateRetention` helper in `dataGovernance.service.ts` is not
   wired to the registry.
4. **No response-deadline tracking.** GDPR gives one month, NDPA similar.
   Nothing measures or alerts on time-to-fulfilment.
5. **Third-party processors are not covered.** Erasure touches this database
   only. Personal data held by payment providers, email senders or analytics
   vendors is not propagated an erasure instruction.
6. **No legal review.** The dispositions above are engineering judgments about
   legal text. They need sign-off from someone qualified to give it before
   this is relied on in a regulatory response.

---

## Running a rights request

```bash
# Verify the registry is current (also runs in CI)
cd backend && npm run privacy:check

# A user raises the request themselves
POST /legal/data-requests        { "type": "ACCESS" | "ERASE" | "PORTABLE" }

# An admin fulfils it — this executes the work, then closes the request
POST /legal/data-requests/:id/fulfill
```

The response carries the export or the erasure receipt, including
`retainedTables` (with reasons), `withheld` and `manualReview`.
