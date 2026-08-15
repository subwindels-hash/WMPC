# WMPC Python SDK

WINDELS MarketPlace Community — Python client. **Zero dependencies**
(stdlib `urllib` only), Python ≥ 3.9.

- `wmpc/operations.py` — **generated** (1,548 methods, one per REST
  operation). Regenerate with `npm --prefix backend run sdk:generate`;
  verify with `sdk:check`. See `GENERATED.md`.
- `wmpc/_runtime.py` — hand-written client: bearer auth, `X-Tenant-ID`,
  JSON bodies, `WmpcApiError` on non-2xx.

## Usage

```python
from wmpc import WmpcClient, WmpcOperations

client = WmpcClient("https://api.windels.com", token="<jwt>", tenant_id="t_1")
api = WmpcOperations(client)

data = api.products_get_()   # or any of the 1,548 operations
```

Responses are untyped (`Any`): the OpenAPI shapes are not hand-authored for
most operations — narrow with your own types.

## Install

```bash
pip install ./sdk/python
```

## Honest limits

- Only `wmpc/operations.py` is machine-derived; untyped OpenAPI shapes stay
  untyped.
- The SDK is contract-derived and syntax-verified here (`ast` parse in the
  guard tests); end-to-end integration against a live environment is
  operational evidence.
