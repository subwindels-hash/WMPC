# @wmpc/ui — WMPC Component Library

**Status:** ✅ DONE (2026-08-15, session 41) — closes the audit row
"Component-library package ⬜ PENDING (pages still styled ad hoc)."

Zero-dependency React primitives styled exclusively with the WMPC design
tokens (`--wmpc-*` CSS custom properties, derived in
`frontend/tokens/design-tokens.css` — see `tokens:check`).

## Install / use

```bash
# tokens stylesheet (design tokens + spinner keyframes)
#   app:  import '../../tokens/design-tokens.css';      (frontend/src/app/layout.tsx)
#   plus import '../../packages/wmpc-ui/src/tokens.css';  (spinner animation)
```

```tsx
import { Button, Card, Badge, Input, Alert, StatCard } from '@wmpc/ui';

<Card title="Orders" description="Last 30 days">
  <StatCard label="Revenue" value="₦1,240,000" delta="+12.4%" />
  <Alert variant="success" title="Paid">Payment captured successfully.</Alert>
  <Button variant="primary">View all</Button>
</Card>
```

## Components (13)

Button · Card · Badge · Input · Select · Textarea · Spinner · Skeleton ·
Alert · Modal · Tabs · StatCard · EmptyState — each typed, JSDoc'd, and
styling only from `var(--wmpc-*)` tokens (light/dark aware via the token
stylesheet).

## Design tokens

Tokens are **derived** (`frontend/scripts/generate-tokens.mjs`) from
`tailwind.config.ts` palettes + `globals.css` semantic vars:

- semantic: `--wmpc-background/foreground/border`, status colors
  `--wmpc-success/danger/warning/info` (light + dark)
- palettes: `--wmpc-primary-*`, `--wmpc-accent-*`, `--wmpc-danger-*`,
  `--wmpc-success-*`, `--wmpc-warning-*`, `--wmpc-info-*` (11 steps each)
- typography: `--wmpc-font-sans`

## Guards

- `npm --prefix frontend run ui:check` — regenerates/verifies the component
  catalog (`frontend/src/lib/component-catalog.json`, byte-stable).
- `backend/tests/designSystemPackage.test.ts` — package integrity + the
  **token drift lock**: every `var(--wmpc-…)` referenced by the package must
  exist in the derived token stylesheet; components must be exported; the
  catalog must stay in sync; frontend typecheck covers the package.
- `tokens:check` — the token stylesheet stays in sync with its sources.
- Release gate criterion #13 + CI run `ui:check` and `tokens:check`.

## Browse

`/design-system` in the app renders every component live, its token
references, and the full token table.

## Honest notes

- The package is typechecked and statically built in the monorepo; it is
  **not published** to a registry (no registry credentials in the sandbox) —
  publishing is operational.
- Components use inline styles + tokens only: no Tailwind dependency at
  runtime, so the package works in any React app that loads the token
  stylesheet.
