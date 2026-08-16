# Embedded PostgreSQL Evidence Transcript — 2026-08-16

**Engine:** real PostgreSQL 17.10 via embedded-postgres
**Port:** 55432
**Database:** wmpc

## Results

| Test | Result |
|------|--------|
| Baseline check | ✅ PASS — 704 models, 73 enums, 6803 columns |
| Typecheck | ✅ PASS — 0 errors |
| Lint | ✅ PASS — 0 errors |
| Offline tests | ✅ 184 files, 2172 tests passing, 0 failing, 45 skipped |
| OpenAPI check | ✅ PASS — 1194 paths, 1559 operations |
| GraphQL check | ✅ PASS — 704 models, 73 enums, 681 queries, 878 mutations |
| Docs portal check | ✅ PASS — 77 docs, 8 sections, 11 artifacts |
| Infrastructure check | ✅ PASS |
| SDK check | ✅ PASS — 1559 operations × 5 languages |
| Events check | ✅ PASS — 22 events, 3 consumers |
| SBOM check | ✅ PASS — 2526 components |
| Diagrams check | ✅ PASS — 6 artifacts |
| Migrations applied | ✅ 77/77 |
| RLS verification | ✅ 685 ENABLE, 29 FORCE, 685 policies, 705 tables |
| Backfill classification | ✅ 645 tables, 0 dupes, 0 missing, platform seeds only |
| Two-tenant negative tests | ✅ 20/20 |
| Documentation portal seed | ✅ 77 entries across 16 volumes |
| SBOM signing pipeline | ✅ Proven with throwaway RSA key |

## Next Steps (Blocked)
- CI activation: GitHub App `workflows: write` permission needed
- Staging re-run: requires provisioned PostgreSQL with real Prisma CLI
- Provider credentials: all external
