# WMPC Software Bill of Materials

Derived by `node scripts/generate-sbom.mjs` from the committed
`package-lock.json` files (backend/frontend/mobile) — CycloneDX 1.5,
deterministic (content-hashed serial, no timestamps). Verify currency:
`node scripts/generate-sbom.mjs --check`.

| Workspace | Components |
|---|---|
| wmpc-backend | 530 |
| wmpc-frontend | 481 |
| wmpc-mobile | 1642 |
| wmpc-ui | 10 |

Total components: **2663**.
