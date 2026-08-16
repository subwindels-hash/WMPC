# WMPC .NET SDK

WINDELS MarketPlace Community — .NET client (net8.0). **No NuGet
dependencies** (`HttpClient` + `System.Text.Json`).

- `src/WmpcOperations.cs` — **generated** (1,548 methods, one per REST
  operation). Regenerate with `npm --prefix backend run sdk:generate`;
  verify with `sdk:check`. See `GENERATED.md`.
- `src/WmpcClient.cs` — hand-written runtime: bearer auth, `X-Tenant-ID`,
  JSON bodies, `WmpcApiException` on non-2xx.

## Usage

```csharp
using Windels.Wmpc;

var client = new WmpcClient("https://api.windels.com", token: "<jwt>", tenantId: "t_1");
var api = new WmpcOperations(client);

var data = await api.ProductsGet_();   // or any of the 1,548 operations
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
- The SDK is contract-derived and structurally verified here (no .NET SDK in
  the sandbox); end-to-end integration against a live environment is
  operational evidence.
