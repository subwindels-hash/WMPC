# WMPC Documentation Portal (STEP 212 / STEP 233)

**Status:** ✅ DONE (2026-08-15, session 40) — closes the audit row
"Documentation portal: 🟡 25 root `.md` files + `documentation_volumes`/
`documentation_pages` tables, but no built portal."

## What this is

| Artifact | Description |
|---|---|
| `docs/portal/index.html` | **Self-contained single-file portal** — all documentation rendered to HTML, searchable sidebar, artifact catalogue, zero network / zero runtime dependencies. Open it directly (`file://`) or serve statically. |
| `docs/portal/index.json` | Machine-readable catalogue: 8 sections · 73 documents (titles, sources, headings, excerpts, rendered HTML) · 11 artifacts. |
| `frontend/src/lib/docs-catalog.json` | Same catalogue, consumed by the frontend `/docs` pages. |
| `frontend/src/app/docs/` | Next.js portal pages: `/docs` (sectioned index) + `/docs/[slug]` (73 SSG content pages). |
| `backend/scripts/seed-documentation-portal.ts` | **DB-gated** seed: populates the 16-volume `documentation_volumes` / `documentation_pages` library (exposed via `/api/v1/documentation/*`) from the catalogue — run on staging: `DATABASE_URL=... npx tsx scripts/seed-documentation-portal.ts [--dry-run]`. |

## Regenerate / verify

```bash
npm --prefix backend run docs-portal:generate   # rebuild portal + catalog + frontend copy
npm --prefix backend run docs-portal:check      # CI drift guard (byte-stable)
node scripts/release-gate.mjs                   # criterion #13 includes docs-portal:check
```

## Browse

- Open `docs/portal/index.html` in any browser (works from disk, no server).
- In the running app: `https://<host>/docs` and `/docs/<slug>`.

## Honest notes

- Content is **derived** from the repository's committed markdown
  (rendered with `marked` at build time) — nothing is hand-synced, and the
  `--check` guard fails if any committed doc changes without a rebuild.
- The frontend pages were **typechecked and statically built** (251 static
  pages, shared First Load 87.5 kB) in-sandbox; the DB seed is
  database-gated and runs on staging.
