# D7.3 · Installation SDK readiness report

**Local result: pass, 5 of 5 clients. Release decision: not authorized.**

Run started 2026-12-13 at 17:35 UTC. Profile `installation-v1/local-https-1`, Linux x64. Each row passed the shared v1 suite and a separate lifecycle against fresh sandbox storage. The matrix covers the checked-out clients, not distributed packages or a seller’s product.

| SDK | Runtime and default transport tested | Protocol | HTTPS lifecycle | Storage reset |
|---|---|---|---|---|
| TypeScript | Node 22.22.3 · fetch | Pass | Pass | Yes |
| Python | Python 3.11 · HTTPSConnection | Pass | Pass | Yes |
| PHP | PHP 8.5.12 · native cURL | Pass | Pass | Yes |
| Java | Java 17 · HttpsURLConnection | Pass | Pass | Yes |
| .NET | CoreCLR 10.0.11 · HttpClient | Pass | Pass | Yes |

Java used the Eclipse compiler with Gson 2.13.2. C# used Roslyn and native libsodium. This is **not** evidence of a Maven/javac or .NET 8 SDK build. The CI workflow builds for JDK 17 and .NET 8 before running the matrix. Hosted results remain unverified.

## What a pass means

1. **Protocol:** 46 shared cases per SDK, including request proofs, malformed responses, package integrity and exact ordinary v1 request bodies for six paths. Rejection of linked recovery by an older service is simulated. No previous deployment was contacted.
2. **Transport:** with the SDK’s default transport, the client connects to a loopback listener with an untrusted certificate but sends no HTTP request. After switching to a trusted certificate, a 307 response produces one request with no redirect follow-up. Both probes return `unavailable`, not an entitlement denial.
3. **Lifecycle:** owner-approved activation, idempotent retry, outage, expiry, paid renewal, separate update eligibility, wrong release pin, exact binary download with one consumed grant, deactivation, linked replacement after a lost reply and final release to zero slots. The service verifies requests signed over the HTTPS URL. Online decisions are not signed offline leases. Clients independently verify the signed update manifest and package digest.
4. **Isolation:** a new PostgreSQL cluster and queue per row, no provider credentials, no production authorization. A local TLS relay forwards only installation requests to the disposable Express server over loopback HTTP. Test trust is confined to each SDK worker. Temporary certificates, private files and database storage are removed on normal teardown.

## Reproduce

Use a non-root Linux x64 checkout without backend dotenv files. Follow the [sandbox setup](developer-sandbox.md#run-the-sdk-checks), [native PHP setup](developer-sandbox.md#run-php-and-wordpress) and [compiled runner setup](developer-sandbox.md#run-java-and-net). WordPress and SQLite are not required for this matrix. Install OpenSSL at `/usr/bin/openssl`, PHP cURL and Sodium, and a JDK with `keytool` beside `java`. The CLI uses `backend/.local/bin/{php,java,dotnet}` and `backend/.venv/bin/python`. Rebuild from current sources; the report command tests existing binaries and does not attest to their provenance.

```sh
# Repository root, with the build tools and Python licensing dependencies on PATH
bash sdk/licensing/prepare.sh
cd backend
npm run -s license:conformance
```

Require exit zero, `localPass:true`, `productionAuthorized:false`, all five rows, and no diagnostics. The command takes no target URL or runtime arguments. It emits only the JSON summary, not HTTP bodies, raw runner output, signing material or customer identifiers. The CI workflow retains that summary for seven days. For one failing row run, for example, `npm run -s license:sandbox -- https-php`. Other names: `https-typescript`, `https-python`, `https-java`, `https-dotnet`.

## Diagnose a failure

| Signal | Next check |
|---|---|
| `preflight` | Verify host, non-root user, development/test mode, absence of dotenv files and no extra arguments. |
| `CHECK_VECTORS_AND_BUILD` | Rebuild and run `npm run licensing-sdk:check` with the intended runtimes on PATH. Missing or skipped cases cannot pass. |
| `CHECK_RUNTIME_AND_WORKER` | Confirm the local runtime link or virtual environment and native modules work without inherited shell settings. |
| `CHECK_LOCAL_STORAGE` | Check the embedded PostgreSQL dependency, local queue, temporary storage and migration runner. |
| `CHECK_HTTPS_AND_LIFECYCLE` | Compare `https-php` with `sdk-php` (substitute the affected language). If only HTTPS fails, check OpenSSL, `keytool`, cURL and runtime trust-file support. Do not disable certificate verification. |
| `RESET_NOT_CONFIRMED` | Check whether provisioning started. If interrupted, verify disposal of that run’s temporary storage and processes before retrying. A preflight failure may create no storage. |

## Remaining release gates

Require clean supported-toolchain builds, tests against published artifacts, hosted TLS and deployment routing, prior-server compatibility, and owner review of the [release blockers](release-candidate.md). WordPress core still uses intercepted HTTP in its [separate scenarios](developer-sandbox.md#run-php-and-wordpress). This report neither certifies a product nor grants a badge, changes rollout flags or permits production traffic.
