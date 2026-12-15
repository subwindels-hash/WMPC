# WMPC Java SDK

WINDELS MarketPlace Community — Java client. Generic runtime: JDK 17 only, zero
dependencies (`HttpURLConnection`).

- `src/main/java/com/windels/wmpc/sdk/WmpcOperations.java` — generated
  (one per REST operation). Regenerate with
  `npm --prefix backend run sdk:generate`; verify with `sdk:check`. See
  `GENERATED.md`.
- `WmpcClient.java` / `WmpcApiException.java` — hand-written runtime: bearer
  auth, `X-Tenant-ID`, raw-JSON bodies, structured errors.

## Installation licensing v1 (preview)

Use JDK 17 and add `com.google.code.gson:gson:2.13.2` to the consuming application for `InstallationClient`. The generic runtime does not use Gson. See the [server example](examples/InstallationExample.java) and [licensing integration notes](../licensing/README.md). The generic bearer operations do not perform installation signing. The client accepts an optional `OfflineLeaseStore` with a pinned raw Ed25519 public key and host-owned load/save methods. It only permits signed, activation-bound leases up to 24 hours; a revocation during a network outage takes effect after expiry.

## Usage

```java
import com.windels.wmpc.sdk.WmpcClient;
import com.windels.wmpc.sdk.WmpcOperations;

WmpcClient client = new WmpcClient("https://api.windels.com")
        .setToken("<jwt>")
        .setTenantId("t_1");
WmpcOperations api = new WmpcOperations(client);

Object data = api.productsGet_();   // or another generated operation
```

Request bodies are raw JSON `String`s; responses are raw JSON `String`s
(`null` for empty bodies). Deserialize with your own JSON library.

## Build

```bash
mvn -f sdk/java/pom.xml package
```

## Honest limits

- Only `WmpcOperations.java` is machine-derived; untyped OpenAPI shapes stay
  untyped (`String` raw JSON).
- The installation client has shared protocol tests with a recording transport. Real host and network acceptance are separate.
