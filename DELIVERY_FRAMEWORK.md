# WMPC — Enterprise Delivery Framework

How work moves from spec to production, and the gate it must pass to get there.
Steps 221–240 (Part XVIII). Companion to `ENGINEERING_STANDARDS.md` (how we
build) — this document covers *how we ship*.

---

## 1. Delivery model

Work is organised into **sessions**, each owning a contiguous range of spec
steps. Per `CLAUDE.md` §7:

> A session is only "done" when every step in it has been built end-to-end,
> tested, deployed, entered in `SESSION_TRACKER.md` as ✅ Complete, and
> **confirmed by the product owner**.

Session N+1 does not start while any step in Session N is ⬜/🟡/🔴. If something
is blocked, it is reported and the session stops — blockers are never papered
over by starting the next session's work.

**Vertical-step rule.** Each step delivers backend *and* frontend. A step is not
"half done" — a backend endpoint with no UI, or a UI with a stubbed endpoint, is
an open seam and is tracked as one.

---

## 2. Audit & certification

Every completed session is audited against the **live repository**, not against
its own tracker entry. The audit pattern that has repeatedly proven necessary:

1. Verify each tracker claim exists in code.
2. Trace the money and auth paths end-to-end for the session's features.
3. Where the audit finds defects, a **Deep Batch 2** repair is session-owned —
   it is fixed before certification, not deferred.
4. Record findings in `SESSION_<N>_AUDIT.md`; certify in `SESSION_TRACKER.md`.

This has caught, among others: an open unverified wallet credit endpoint,
client-trusted checkout pricing, simulated installment payments, and paid course
content leaking. **Tracker claims have been wrong before; the audit assumes they
are wrong until verified.**

---

## 3. The production-readiness gate

One command: `npm run gate` (`node scripts/release-gate.mjs`). Twelve criteria.
Exit 0 only if all twelve pass.

The gate separates two kinds of criteria and treats them differently:

- **Automatable** — runs the real check live (schema, migrations, lint,
  typecheck, tests, builds, scans).
- **Human-governed** — verifies the required *attestation evidence* exists in
  the repo. The gate **never fabricates a human sign-off**; it enforces that the
  evidence is present and dated.

| # | Criterion | Kind |
|---|---|---|
| 1 | Schema/migration integrity | automated |
| 2 | Baseline migration matches schema | automated |
| 3 | Security gates (lint, helmet, rate limit, secret scan) | automated |
| 4 | AI safety validation + full backend suite | automated |
| 5 | Performance objectives (build + bundle budget) | automated |
| 6 | WCAG 2.2 AA compliance | attestation |
| 7 | DR validation | attestation + controls |
| 8 | Observability coverage | automated |
| 9 | Docs updated | attestation |
| 10 | Compliance evidence (NDPR/GDPR/PCI) | attestation |
| 11 | Runbooks approved | attestation |
| 12 | Executive production-readiness review | attestation |

### 3.1 Reading a red gate honestly

A red gate is information, not an obstacle to route around. The two forbidden
responses are (a) weakening a check to make it pass and (b) writing an
attestation for a review that never happened.

When a criterion fails, the correct actions are: do the work, or record the
blocker with its owner and what would unblock it.

---

## 4. Accessibility (WCAG 2.2 AA)

**Standard.** WCAG 2.2 Level AA is the platform's accessibility target, applied
to every customer-facing surface.

**Built-in controls** (verified present in code):
- Accessibility & Inclusive Design Framework surface at
  `frontend/src/app/accessibility` (Step 263) — audit scoring, WCAG rule list,
  colour-blind safety checks, accessibility assistant.
- `AccessibilityAudit` model (Session 16) persists audit records.
- Keyboard operability, ARIA labelling, and visible focus indicators are
  build requirements per `ENGINEERING_STANDARDS.md` §7.
- `prefers-reduced-motion` is honoured by all decorative motion; the Christmas
  homepage's snow/sparkle/lights layer disables itself under it.
- High-contrast themes, adjustable font sizes, captions/transcripts.

**Verification performed.** Automated and manual structural checks: 9-viewport
sweep (1920→320 px) with 0 px horizontal overflow, no clipped controls or
overlapping text; 486 focusable elements enumerated and keyboard-reachable on
the most complex page; reduced-motion path exercised.

**Independent audit status: ⬜ PENDING.** No third-party WCAG 2.2 AA audit has
been commissioned or completed, and no assistive-technology (JAWS/NVDA/VoiceOver)
certification exists. The controls above are implemented and self-verified; a
formal external audit remains outstanding and is required before claiming
compliance to customers.

---

## 5. Disaster recovery

See `PRODUCTION_READINESS.md` §Disaster Recovery for the operational plan, RPO/RTO
targets and drill evidence. Framework requirements:

- `BusinessContinuityPlan` and `DrDrill` control models exist in the schema
  (Step 170) and drills are recorded as rows, not prose.
- A restore drill must verify **content**, not just row counts — the executed
  drill compares sha256 per table.
- Drill transcripts are committed under `docs/ops/`.

---

## 6. Release process

1. Land work on the session branch; keep the tree green.
2. Run `npm run gate` and attach the output.
3. Resolve every red criterion, or record it as a blocker with an owner.
4. Update `SESSION_TRACKER.md` and `ARCH_DECISION_LOG.md`.
5. Obtain product-owner confirmation (the only thing that closes a session).
6. Tag and deploy; execute the pre-flight in `PRODUCTION_READINESS.md` §5.

---

## 7. Roles

| Role | Owns |
|---|---|
| Engineering | Criteria 1–5, 8; standards conformance |
| Security & Compliance | Criteria 3, 10; NDPR/GDPR/PCI evidence |
| Accessibility | Criterion 6; external audit commissioning |
| SRE / Ops | Criteria 7, 8, 11; DR drills, runbooks, observability |
| Product Owner | Criterion 12; session confirmation; FORCE-RLS cutover order |

---

## 8. Current delivery status (2026-08-13)

**Gate: 7/12 → see `PRODUCTION_READINESS.md` §Final checklist for the live tally.**

Feature delivery is complete across all defined spec parts (Parts XVI and XXI
were never supplied and are recorded as spec gaps, not skipped work). The
remaining blockers are **operational, not architectural**: they require staging
PostgreSQL, live provider credentials, and a GitHub App permission — none of
which can be satisfied from the development sandbox.

That distinction matters for planning: no further feature engineering is
required to reach release, but the platform is **not** releasable until the
operational evidence in `PRODUCTION_READINESS.md` §4 is produced.
