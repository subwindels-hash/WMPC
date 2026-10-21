# WMPC Documentation Portal (STEP 212 / STEP 233)

**Status:** ✅ DONE (2026-08-15, session 40) — closes the audit row
"Documentation portal: 🟡 25 root `.md` files + `documentation_volumes`/
`documentation_pages` tables, but no built portal."

**Scope: INTERNAL ONLY.** This portal is built from *every* committed markdown
file, so it necessarily contains internal engineering records — build reports,
session trackers, audits, internal specifications, operations runbooks, the
SBOM and the STRIDE threat model. It is an engineering tool and is **not**
published on the marketplace website.

## What this is

| Artifact | Description |
|---|---|
| `docs/portal/index.html` | **Self-contained single-file portal** — all documentation rendered to HTML, searchable sidebar, artifact catalogue, zero network / zero runtime dependencies. Open it directly (`file://`) or serve statically. |
| `docs/portal/index.json` | Machine-readable catalogue: 9 sections · 131 documents (titles, sources, headings, excerpts, rendered HTML) · 11 artifacts. |
| `backend/scripts/seed-documentation-portal.ts` | **DB-gated** seed: populates the 16-volume `documentation_volumes` / `documentation_pages` library (exposed via the **admin-only** `/api/v1/documentation/*` API) from the catalogue — run on staging: `DATABASE_URL=... npx tsx scripts/seed-documentation-portal.ts [--dry-run]`. |

## Regenerate / verify

```bash
npm --prefix backend run docs-portal:generate   # rebuild the portal (internal only)
npm --prefix backend run docs-portal:check      # CI drift guard (byte-stable)
node scripts/release-gate.mjs                   # criterion #13 includes docs-portal:check
```

## Browse

- Open `docs/portal/index.html` in any browser (works from disk, no server).
- There is **no public route** for this portal, by design.

## Public help content lives elsewhere

Customer- and vendor-facing help is **not** derived from this catalogue. It is
hand-authored in `frontend/src/lib/helpCenter.ts` and served by the public
**Help Center** at `/help` (`/help/<slug>` for articles).

The `/docs` and `/documentation` routes previously published this catalogue on
the public marketplace. Both are retired: the frontend config issues permanent
server-side redirects from them to `/help`, and the generated public pages plus
the generated frontend catalogue copy have been deleted. Do not reintroduce a
website artifact in the generator without an explicit access decision — see the
INTERNAL ONLY note in `backend/scripts/generate-docs-portal.mjs`.

## Honest notes

- Content is **derived** from the repository's committed markdown
  (rendered with `marked` at build time) — nothing is hand-synced, and the
  `--check` guard fails if any committed doc changes without a rebuild.
- The internal 16-volume library API is authenticated **and** restricted to
  `ADMIN` / `SUPER_ADMIN` / `CONTROL_ADMIN`. Authentication alone would have
  exposed every internal record to any signed-in shopper.
