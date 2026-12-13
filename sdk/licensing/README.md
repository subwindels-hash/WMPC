# Online installation clients · v1 preview

These source clients target the WMPC `/api/v1/licensing` profile only. No production enrollment, published package or offline lease. The generic generated operations cannot replace these clients.

- [TypeScript](../typescript/examples/installation.ts): Node 22+, WebCrypto Ed25519 and global fetch. Build with your TypeScript application. The signer accepts UTF-8 bytes and returns a promise for a 64-byte ArrayBuffer.
- [PHP / WordPress](../php/examples/wordpress.php): PHP 8.1+ with Sodium. Use the PHP SDK's Composer autoloader. Pass `InstallationClient::wordpress(...)` inside WordPress, or omit the transport for cURL. The signer accepts a binary string and returns a raw 64-byte signature. Use a trusted host signing service or platform key store. The example is not an installable plugin or an admin endpoint.

- [Python](../python/examples/installation.py): `python3 -m pip install './sdk/python[licensing]'` from the repository root. Import `wmpc.installation` on Python 3.9+ with `cryptography>=44`. Supply a callable accepting and returning bytes. Use `str(uuid.uuid4())` for a new request and `download_update` for release retrieval.
- [Java](../java/examples/InstallationExample.java): JDK 17 and `com.google.code.gson:gson:2.13.2` (declare this optional dependency in the consuming application). Supply a `JsonObject` config and an Ed25519 `InstallationClient.Signer` returning `byte[]`. Use `UUID.randomUUID().toString()` and explicitly pass `"stable"` or `"beta"` to `downloadUpdate`.
- [.NET](../dotnet/examples/InstallationExample.cs): .NET 8, `InstallationClient.Config`, and a `Func<byte[], byte[]>` signer. Install native libsodium (`libsodium-dev` on Ubuntu, `libsodium` library name) for release verification. Use `Guid.NewGuid()`, `Descriptor()`, `ActivateAsync`, `CheckAsync`, `ReleaseAsync` and `DownloadUpdateAsync`. Check `decision.Use`; `Support` and `Updates` are nullable on an unavailable result.

## Provision once per installation

1. In trusted host configuration set `origin` to the exact lowercase HTTPS API origin without path or trailing slash, plus numeric `tenantId` and `productId`. Do not read origin, tenant or manifest pins from a pairing, a web request or the package being updated.
2. Persist a new lowercase `installationId` UUID and a dedicated Ed25519 key handle in protected platform storage. Set `publicKey` to the raw 32-byte public key encoded as unpadded base64url. Set `environment` to `PRODUCTION`, `STAGING`, `DEVELOPMENT` or `LOCALHOST` as approved by the plan. Supply `host` as the canonical lowercase ASCII hostname for sites; omit it for devices. Never distribute a shared key or copy an existing binding to a clone. In WordPress, scope the handle and binding to the individual site and restrict pairing and release to authorized administrators.
3. Give the owner only the fields from `descriptor()`. The owner creates a pairing in **My Licenses**. Return the approved JSON to the same installation. Pass that object and a new idempotency UUID to `activate`. Use `crypto.randomUUID()` or `InstallationClient::requestId()` in TypeScript or PHP respectively, or the equivalent above. The server checks the five-minute challenge. Persist the returned `{activationId, licenseId}` together as the binding. Do not persist the challenge, owner key, cookies or account token.
4. Pass that binding and the actual installed version to `check`. Enable use **only** for `use: 'allow'`. A `deny` is a current decision. Read `support` and `updates` separately. `unavailable` has neither flag and conveys no authorization or evidence of revocation. Do not cache decisions as leases. Do not lock the user out of managing their own site or deleting the integration.
5. Before moving, call `release(binding, reason, requestId)` (3–500 characters, no private data). After success remove the local binding. If the signer's unavailable or the result is uncertain, reconcile in My Licenses before re-pairing.

## Optional controlled update download

Call `downloadUpdate(binding, installedVersion, pinnedKey, channel)` with a three-part numeric version, the independent **Windels release verification public key** (raw Ed25519, unpadded base64url), and `stable` (default) or `beta`. Pin `windels-v1` out of band. Never use the installation key as the release pin. The client checks for a newer eligible compatible release, authenticates the original signed manifest string, checks scope and minimum version, obtains one grant and exchanges it using the fixed API path. A successful result contains `version` and `bytes` (binary data, not base64); size and SHA-256 must match the signed manifest. `null` means no applicable update. No installer, archive extraction, dependency evaluation or persistent anti-rollback ledger is provided. Verify local platform and dependency requirements separately. An interrupted transfer may have counted; reconcile before starting another download.

## Failures, retries and compatibility

Built-in HTTP transports use 10-second timeouts, disable redirects and do not implement application retries. Python and Java use socket/connect timeouts, not an overall transfer deadline. Bound the whole operation and host signing time separately. Use only trusted transports with no ambient session, cookie manager or credential injection. JSON responses are limited to 128 KiB; packages to 16 MiB. Use TLS verification. Do not log request bodies, exception arguments, raw HTTP traces, challenges, signatures or grants, including in WordPress hooks. `check` translates failures to `unavailable`; other operations throw a generic exception. Use bounded backoff with jitter, not a request loop. Reuse an activation or release UUID only for an identical retry; every invocation signs with a fresh nonce. A closed binding may no longer authorize a release retry. Do not replay a download exchange.

New optional fields can be ignored within v1. Unknown key profiles, incompatible manifests or missing required rights do not authorize actions. Breaking changes require a new documented profile and new vectors before adoption. Do not silently fall back to generic bearer operations or offline access.

## Verification

With the above runtimes, Maven, native PHP CLI + Sodium, and the backend dependencies and Prisma client installed, run from the repository root:

```sh
bash sdk/licensing/prepare.sh
npm --prefix backend run licensing-guide:check
npm --prefix backend run licensing-sdk:check
```

Rebuild after changing Java or C# sources. The dedicated SDK check requires all five runtimes; the ordinary Vitest run exercises TypeScript alone unless `WMPC_SDK_LANGUAGES` lists additional runners (`php,python,java,dotnet`).

The [shared vectors](v1.json) and [runner](../../backend/tests/installationSdk.test.ts) generate ephemeral key pairs and synthetic responses. All five implementations send their own signed requests to recording transports. The backend checks the transcripts with its real request schemas and signature verifier; Redis nonce storage is stubbed and freshness is checked independently. WordPress HTTP is stubbed. No live customer, package, credential or network endpoint is required. Native cURL, real WordPress, platform storage, and live HTTPS acceptance remain deployment checks.
