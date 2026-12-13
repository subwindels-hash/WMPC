# WMPC PHP SDK

WINDELS MarketPlace Community — PHP client. Zero dependencies
(HTTP stream contexts), PHP ≥ 8.1, PSR-4 `Windels\Wmpc\`.

- `src/WmpcOperations.php` — generated (one per REST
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

## Installation licensing v1 (preview)

Use [InstallationClient](src/InstallationClient.php) instead of generated operations for signed requests. See the [WordPress example](examples/wordpress.php) and [integration notes](../licensing/README.md). Requires PHP 8.1+, Sodium and WordPress HTTP or cURL.

## Honest limits

- Only `src/WmpcOperations.php` is machine-derived; untyped OpenAPI shapes
  stay untyped (`array` bodies, `mixed` responses).
- The generic client has structural checks. The installation client has shared protocol tests with a stubbed WordPress HTTP layer, not live WordPress acceptance.
