# WMPC Python SDK

WINDELS MarketPlace Community — Python client. Generic runtime: zero dependencies
(stdlib `urllib` only), Python ≥ 3.9.

- `wmpc/operations.py` — generated (one per REST
  operation). Regenerate with `npm --prefix backend run sdk:generate`;
  verify with `sdk:check`. See `GENERATED.md`.
- `wmpc/_runtime.py` — hand-written client: bearer auth, `X-Tenant-ID`,
  JSON bodies, `WmpcApiError` on non-2xx.

## Installation licensing v1 (preview)

Install `python3 -m pip install './sdk/python[licensing]'` and import `InstallationClient` from `wmpc.installation`. The optional extra supplies Ed25519 verification. See the [server example](examples/installation.py) and [licensing integration notes](../licensing/README.md). The generic bearer operations do not perform installation signing.

For plan-authorized offline grace, pass `offlineLease` in the config with a pinned raw Ed25519 `publicKey` plus integrator-owned `load` and `save` callables. The SDK validates the signed lease against tenant, product, license, activation and expiry, with a hard 24-hour maximum. Legacy plans default to online-only. A revocation occurring during network isolation can take effect only when the lease expires; keep configured grace minimal.

## Usage

```python
from wmpc import WmpcClient, WmpcOperations

client = WmpcClient("https://api.windels.com", token="<jwt>", tenant_id="t_1")
api = WmpcOperations(client)

data = api.products_get_()   # or another generated operation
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
- The installation client has shared protocol tests with a recording transport. Real host and network acceptance are separate.
