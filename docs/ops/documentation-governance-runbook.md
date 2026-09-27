# Documentation governance runbook

## Why this exists

The repository carries a large documentation surface. Prose rots silently: a
file is renamed, a script is replaced, a count becomes wrong — and nobody
notices until an operator follows a runbook during an incident and it fails.

Two automated gates make documentation falsifiable. Both run in CI
(`backend-gates`) and as criterion 14 of the release gate.

| Gate | Command | Fails when |
|---|---|---|
| Capability matrix drift | `npm run capability:check` | `docs/CAPABILITY_MATRIX.md` no longer matches what the code generates |
| Documentation references | `npm run docs:check` | A documented repository path, `npm run` command, or relative markdown link does not resolve |
| Verified inventory | `npm run inventory:check` | A number in `verifiedInventory` disagrees with the artifact it describes |

## Why the inventory gate exists

The first two gates check that documentation *points* at things that exist.
Neither checks whether what it *says* is true.

`verifiedInventory` in `production-status.json` was guarded by a test that
asserted the block equalled a hardcoded copy of the same nine numbers. That
detects an edit. It cannot detect a number being wrong, because nothing ever
compared it to the system it described. Two of the nine were false:

| Value | Claimed | Actual | Wrong since |
|---|---:|---:|---|
| `frontendTestsPassed` | 90 | 120 | phase 8 added 30 a11y tests |
| `frontendStaticPages` | 304 | 311 | docs sections were added |

Both guards stayed green throughout. `backend/scripts/verify-inventory.mjs`
now computes each number from its source.

The same rot then happened one level out. The gate guarded
`production-status.json` and nothing else, so on 2026-09-27
`production-readiness-status-2026-09-27.md` published 2,369 backend tests,
90 frontend tests and 304 routes — all three pre-correction — on the same day
the JSON beside it carried 2,463 / 120 / 311. A machine-readable file is not
the surface a person reads. Prose that restates an inventory number is now
matched by `PROSE_CLAIMS` in the same script and fails the build when it
disagrees with the guarded value.

### Derived vs measured

| Kind | Values | Checked |
|---|---|---|
| **Derived** | `prismaModels`, `prismaEnums`, `openApiPaths`, `openApiOperations`, `graphQlQueries`, `graphQlMutations` | Always — parsed from committed artifacts |
| **Measured** | `backendTestsPassed`, `frontendTestsPassed`, `frontendStaticPages` | Only against real run output |

A measured value cannot be confirmed by reading the repository; it only
exists once something is executed. CI tees the backend suite, frontend suite
and `next build` to `operations/evidence/` and uploads them; the release gate
downloads them and runs the check with `--strict`, which **fails if a
measured number has no run behind it**. A number nobody measured must not be
presented as verified.

> This paragraph described the intended design for two phases while
> `scripts/release-gate.mjs` passed the evidence flags **without `--strict`**.
> A download that produced nothing therefore degraded in silence to checking
> the eight derived values, and the gate still printed
> `inventory N values confirmed`. The flag is now passed unconditionally, the
> `release-gate` CI job fails when the evidence files do not arrive, and
> `releaseGateInventoryStrictness.test.ts` fails if either is removed.

Run the gate outside CI and there is no uploaded evidence to download. It does
not skip the check and it does not ask you to run the suites again: criterion 4
already executes the backend suite and criterion 5 already executes
`next build`, so the gate writes that output to `operations/evidence/` and runs
the frontend unit suite for the third value. `--strict` holds everywhere.

### `frontendStaticPages` moves when you add a document

The docs portal renders one static page per markdown document, so adding a
runbook changes the built page count. That is not drift to be suppressed —
it is the number genuinely changing — but it does mean a documentation-only
change can turn the release gate red. Re-measure and update the pin:

```bash
cd frontend && npm run build   # read the final "Generating static pages (N/N)"
```

This has already happened once: a 310 pin was measured before a runbook was
added, CI measured 311, and the gate correctly refused the stale value.

### When this gate fails

Find out which side is wrong before touching anything. If the system changed,
the number is stale — update `production-status.json`. If the number was
always wrong, say so in the commit. Do not re-pin a value to make the gate
quiet; that is precisely the failure mode the old test institutionalised.

## The status surfaces

There are exactly three, and they have distinct jobs:

| Surface | Job | Maintained by |
|---|---|---|
| `docs/ops/production-status.json` | Machine-readable release state, phases, blockers, certification sign-offs | Humans, by review |
| `docs/CAPABILITY_MATRIX.md` | Measured inventory and per-capability status tiers | Generated — never edited |
| `docs/ROADMAP.md` | The single current plan | Humans, by review |

Everything else is either a runbook (operational instructions) or history
(session logs, audits, drill transcripts). History is never updated in place.

## Status tiers

The generator can only observe evidence; it cannot assert status.

| Tier | Earned by |
|---|---|
| `IMPLEMENTED` | The HTTP surface is mounted in `backend/src/routes/` |
| `TESTED` | A test in `backend/tests/` or `frontend/tests/` exercises it |
| `STAGED` | A browser journey or hosted workflow exercises it |
| `PRODUCTION_CERTIFIED` | Its id appears in `certifiedCapabilities` in `production-status.json` |

Tiers are cumulative. `certifiedCapabilities` is currently empty, which is
correct: no capability has hosted certification evidence yet.

### Recording a certification

1. Complete the hosted evidence required by the relevant release blocker.
2. Attach the evidence (workflow run URL, report artifact) to the change.
3. Add the capability id to `certifiedCapabilities`.
4. Run `npm run capability:matrix` and commit the regenerated matrix.

Never add an id without linked evidence. The gate cannot detect a false
sign-off — this step is governed by review, and that is the point.

## Adding or renaming a capability

Edit the `CAPABILITIES` table in `scripts/generate-capability-matrix.mjs`:
give the capability a stable `id`, a `surface` regex that matches its real
mount, and a `match` regex for evidence discovery. Then regenerate. A wrong
`surface` shows up immediately as an unexpected `ABSENT` row.

## When the reference check fails

It reports the document and the reference. Choose one:

1. **The document is wrong** — fix the document. This is the usual case and
   the reason the gate exists.
2. **The artifact should exist but does not** — restore or generate it.
3. **The reference is intentionally absent** (build output, runtime
   directory, vendored artifact, historical statement) — add an entry to
   `scripts/ci/docs-reference-allowlist.json` with a justification and an
   owner.

Never widen the matcher to make a failure disappear. An allowlist entry is a
reviewed claim; a loosened matcher is an invisible loss of coverage.

## What the checks deliberately do not do

- **External URLs are not fetched.** Network state is not a property of this
  repository, and checking it would make the gate flaky.
- **Bare filenames in prose are ignored.** `page.tsx` is shorthand, not a
  location. Only slash-bearing paths are treated as claims.
- **Counts in historical documents are not policed.** Session logs and audits
  are records of a moment. Current counts belong in the generated matrix.

## Release smoke

```bash
npm run capability:matrix   # regenerate
npm run capability:check    # must pass with no diff
npm run docs:check          # must pass
```
