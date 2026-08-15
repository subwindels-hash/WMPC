# WMPC PHP SDK

WINDELS MarketPlace Community — PHP client. **Zero dependencies**
(HTTP stream contexts), PHP ≥ 8.1, PSR-4 `Windels\Wmpc\`.

- `src/WmpcOperations.php` — **generated** (1,548 methods, one per REST
  operation). Regenerate with `npm --prefix backend run sdk:generate`;
  verify with `sdk:check`. See `GENERATED.md`.
- `src/WmpcClient.php` / `src/WmpcApiException.php` — hand-written runtime:
  bearer auth, `X-Tenant-ID`, JSON bodies, structured errors.

## Usage

```php
use Windels\Wmpc\WmpcClient;
use Windels\Wmpc\WmpcOperations;

$client = new WmpcClient('https://api.windels.com');
$client->setToken('<jwt>');
$client->setTenantId('t_1');
$api = new WmpcOperations($client);

$data = $api->productsGet_();   // or any of the 1,548 operations
```

Responses are `mixed`: the OpenAPI shapes are not hand-authored for most
operations — narrow with your own types.

## Install

```bash
composer require windels/wmpc-sdk:@dev
# or point the repository at this directory:
# composer config repositories.wmpc path ../../sdk/php
```

## Honest limits

- Only `src/WmpcOperations.php` is machine-derived; untyped OpenAPI shapes
  stay untyped (`array` bodies, `mixed` responses).
- The SDK is contract-derived and structurally verified here (no PHP runtime
  in the sandbox); end-to-end integration against a live environment is
  operational evidence.
