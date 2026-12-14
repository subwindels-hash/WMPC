# WMPC SDK candidates

Generated from `release/catalog.json`. Not published.

## 4.7.0-rc.1

- All five installation clients validate and sign optional linked replacements; ordinary v1 request bodies are unchanged.
- The npm package exposes compiled ES modules and TypeScript declarations instead of uncompiled source.
- The generated PHP operations file now loads as a PSR-4 class instead of printing its source.
- PHP WmpcApiException exposes the string API error as apiCode without redeclaring RuntimeException::code.
- Generated operations include the current licensing library, agreement and seller policy endpoints.

**Upgrade:** Use public package entry points. Keep existing bindings, key handles and manifest pins. Enable linked recovery only against an opted-in development server.
