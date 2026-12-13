# WMPC TypeScript SDK

WINDELS MarketPlace Community — TypeScript client (Node.js ≥ 18, global fetch).

- `src/operations.ts` — generated (one per REST operation).
  Regenerate with `npm --prefix backend run sdk:generate`; verify with
  `sdk:check`. See `GENERATED.md`.
- `src/runtime.ts` — hand-written client: bearer auth, `X-Tenant-ID`,
  JSON bodies, `WmpcApiError` on non-2xx.

## Installation licensing v1 (preview)

Use [InstallationClient](src/installation.ts) on Node 22+ with WebCrypto, not generated operations. See the [example](examples/installation.ts) and [integration notes](../licensing/README.md).

## Usage

```ts
import { Wmpc } from '@windels/wmpc-sdk'; // or ../sdk/typescript/src/index.ts

const wmpc = new Wmpc({ baseUrl: 'https://api.windels.com', token: '<jwt>', tenantId: 't_1' });

const data = await wmpc.operations.products_get_(/* path params */);
```

Responses are `unknown` (the OpenAPI shapes are not hand-authored for most
operations); narrow with your own types or a JSON validator.

## Honest limits

- Only `src/operations.ts` is machine-derived; untyped OpenAPI shapes stay
  untyped (`Record<string, unknown>` bodies, `unknown` responses).
- The SDK is contract-derived and typechecked here; end-to-end integration
  against a live environment is operational evidence.
