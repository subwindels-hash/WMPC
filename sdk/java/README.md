# WMPC Java SDK

WINDELS MarketPlace Community — Java client. **JDK 17 only, zero
dependencies** (`HttpURLConnection`).

- `src/main/java/com/windels/wmpc/sdk/WmpcOperations.java` — **generated**
  (1,548 methods, one per REST operation). Regenerate with
  `npm --prefix backend run sdk:generate`; verify with `sdk:check`. See
  `GENERATED.md`.
- `WmpcClient.java` / `WmpcApiException.java` — hand-written runtime: bearer
  auth, `X-Tenant-ID`, raw-JSON bodies, structured errors.

## Usage

```java
import com.windels.wmpc.sdk.WmpcClient;
import com.windels.wmpc.sdk.WmpcOperations;

WmpcClient client = new WmpcClient("https://api.windels.com")
        .setToken("<jwt>")
        .setTenantId("t_1");
WmpcOperations api = new WmpcOperations(client);

Object data = api.productsGet_();   // or any of the 1,548 operations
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
- The SDK is contract-derived and structurally verified here (no JDK/Maven in
  the sandbox); end-to-end integration against a live environment is
  operational evidence.
