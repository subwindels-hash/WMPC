# WMPC .NET SDK

WINDELS MarketPlace Community — .NET client (net8.0). No NuGet
dependencies (`HttpClient` + `System.Text.Json`).

- `src/WmpcOperations.cs` — generated (one per REST
  operation). Regenerate with `npm --prefix backend run sdk:generate`;
  verify with `sdk:check`. See `GENERATED.md`.
- `src/WmpcClient.cs` — hand-written runtime: bearer auth, `X-Tenant-ID`,
  JSON bodies, `WmpcApiException` on non-2xx.

## Online licensing v1 (preview)

Use `InstallationClient` with a host signer. Signed release verification additionally requires the native `libsodium` library. See the [server example](examples/InstallationExample.cs) and [licensing integration notes](../licensing/README.md). The generic bearer operations do not perform installation signing.

## Usage

```csharp
using Windels.Wmpc;

var client = new WmpcClient("https://api.windels.com", token: "<jwt>", tenantId: "t_1");
var api = new WmpcOperations(client);

var data = await api.ProductsGet_();   // or another generated operation
```

Responses are `object?` (JSON-decoded via `System.Text.Json`): the OpenAPI
shapes are not hand-authored for most operations — narrow with your own
types.

## Build

```bash
dotnet build sdk/dotnet/WmpcSdk.csproj
```

## Honest limits

- Only `src/WmpcOperations.cs` is machine-derived; untyped OpenAPI shapes
  stay untyped (`object?` bodies/responses).
- The installation client has shared protocol tests with a recording transport. Real host and network acceptance are separate.
