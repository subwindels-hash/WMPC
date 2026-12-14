# SDK release candidates · local only

`4.7.0-rc.1` is an unpublished candidate, not an upgrade requirement. Python uses the equivalent `4.7.0rc1`. The SDK package version is independent of the installation protocol (`v1`), the WordPress plugin version and the seller’s software version. See the [changelog](../CHANGELOG.md) and [installation contract](../licensing/README.md).

## Prepare a build machine

Use a clean, trusted Linux x64 checkout, Node 22 with npm, backend dependencies and generated Prisma client, Python 3.11+ in an active virtual environment, PHP CLI 8.1+ with Sodium and cURL, JDK 17, Maven, .NET 8 SDK and native libsodium. Use the same Python environment for `python3` and `pip`. Install the build dependencies and populate the Gson dependency directory **before** going offline. Run from the repository root:

```sh
python3 -m pip install 'setuptools>=68,<81' 'wheel>=0.45,<0.46' 'cryptography>=44'
bash sdk/licensing/prepare.sh
```

The preparation step may download dependencies. The candidate builder uses local tools and dependencies, not a registry publishing client. No registry credentials are needed. Use a writable temporary directory outside the checkout. The destination must not exist.

```sh
python3 sdk/release/release.py check
python3 -B -m unittest discover -s sdk/release
python3 sdk/release/release.py build /tmp/wmpc-candidate
```

The builder checks generated operation drift and versions, stages package inputs, installs the results in an isolated consumer tree, runs the shared protocol vectors, then writes the manifest and moves the complete bundle into place. On failure it discards staging. The normal build requires **all five** installed clients to pass. No silent source fallback. The separate [HTTPS matrix](../../docs/licensing/sdk-conformance.md) exercises the checkout, not these installed artifacts.

| Artifact | Consumer check | Runtime requirements for licensing |
|---|---|---|
| `windels-wmpc-sdk-4.7.0-rc.1.tgz` | Offline npm install; Node ESM import and strict TypeScript declaration check | Node 22+ with WebCrypto |
| `wmpc_sdk-4.7.0rc1-py3-none-any.whl` | `pip install --no-index --no-deps --target` | `cryptography>=44` installed separately |
| `windels-wmpc-sdk-4.7.0-rc.1.zip` | Extract, lint every class, load via the manifest’s PSR-4 mapping | PHP 8.1+, Sodium, cURL; Composer resolution not tested |
| `wmpc-sdk-4.7.0-rc.1.jar` and `pom.xml` | Compile example and runner against the JAR, without SDK source directories on the classpath | Java 17, Gson 2.13.2 alongside the JAR |
| `Windels.Wmpc.4.7.0-rc.1.nupkg` | `dotnet pack`, then restore an exact `PackageReference` using a new cache and only the local directory | .NET 8 and native libsodium |

**Rehearsal only:** `--source-dotnet` substitutes a source ZIP for NuGet and excludes .NET from `protocolPassed`. It never demonstrates a native package pass. `--ecj /path/to/compiler.jar` optionally uses an independently provisioned Eclipse compiler targeting Java 17. Neither flag is used by the native CI build. These options do not bypass any of the other client checks.

## Verify before installing

For a native candidate pass `--require-native` to `verify`. This is mandatory in the native build and CI. It rejects the rehearsal profile and checks the NuGet package ID, version and nonempty `lib/net8.0/Windels.Wmpc.dll` entry. This metadata check does not execute the assembly or replace the installed consumer tests. A digest computed in the build job checks consistency only; obtain an independent trusted pin for review.

Keep the build’s printed manifest SHA-256 separately from the bundle. Get the trusted value from the build owner, not from a file alongside untrusted downloads. In the matching candidate checkout, with `EXPECTED_SHA256` set to that value:

```sh
python3 sdk/release/release.py verify --require-native /tmp/wmpc-candidate "$EXPECTED_SHA256"
```

Verification checks the manifest pin, mode, version, package names, protocol coverage and SHA-256 of every listed package, the POM and changelog. Missing, extra or symlinked files are rejected. Require `Verified: native` for native package evidence. Digests detect changes relative to the trusted pin; they are **not** publisher signatures, provenance or permission to distribute. Archive timestamps can differ between builds. The manifest always sets `publicationAuthorized:false`.

## Inspect a bundle in the developer portal

Open `/developer/licensing/v1#sdk` in a secure browser context. The language selector sets a shareable SDK slug, for example `/developer/licensing/v1?sdk=java#sdk`. The reviewed examples are freely downloadable. Candidate archives are **not** served by this page.

If you have a build, choose **Verify a local bundle and download packages**. Select all eight files together (the five packages, POM, changelog and manifest). Extract only the outer ZIP first if applicable. Supply the independently obtained **manifest** digest, not a ZIP digest. The browser accepts up to 8 MiB per file and a 16 KiB manifest. It checks the pinned manifest, file set, protocol coverage and every checksum locally. Change languages to save individual verified bytes. A source rehearsal never offers a NuGet file. Editing either input or selecting **Clear files** removes the result. Use the CLI for larger builds.

## Upgrade from 4.6.0

1. Back up the current package lock and deployment configuration. Keep installation UUIDs, key handles, saved bindings, origin, tenant, product and pinned release key intact. Never copy an installation key into the package.
2. Test in staging. For npm install the verified tarball with `npm install --offline --ignore-scripts /tmp/wmpc-candidate/windels-wmpc-sdk-4.7.0-rc.1.tgz`. Import `InstallationClient` from `@windels/wmpc-sdk`, not `src/` paths. The package is ESM only. When working from source, compile with `backend/node_modules/.bin/tsc -p sdk/typescript/tsconfig.build.json` first.
3. For Python install the verified wheel into a clean virtual environment with `cryptography` available. Import `InstallationClient` from `wmpc.installation`. For PHP extract the ZIP into a new versioned directory and use `composer.json`’s PSR-4 mapping. Read `WmpcApiException::$apiCode` for the marketplace string code and `$status` for the HTTP status, not the inherited exception code.
4. For Java replace the old JAR rather than stacking versions. Keep Gson on the classpath. For .NET restore the exact candidate from the verified local directory, **not** the rehearsal ZIP.
5. Check the existing binding before considering reactivation. Normal v1 requests require no migration. Linked recovery needs explicit owner approval and a supporting development server. Never retry a refused replacement by dropping its link. Roll back by restoring the previous package and lockfile. Do not restore a retired activation or downgrade a pending linked approval to an older client.

## Cut the next candidate

Append a numbered `X.Y.Z-rc.N` entry with reviewed changes and migration instructions to [catalog.json](catalog.json). Advance beyond the baseline and all prior entries. Align the five package manifests and `sdk/python/wmpc/__init__.py`, mapping `-rc.N` to `rcN` for Python. Run `python3 sdk/release/release.py notes` to regenerate the changelog. Review the public summary separately in `backend/scripts/generate-licensing-guide.mjs`, run `npm --prefix backend run licensing-guide:generate` and `python3 -B -m unittest discover -s sdk/release`, then review the diff and build into a new directory. Never replace an already shared candidate with changed contents under the same version. Stable promotion, package signing, license review, registry ownership and publishing are separate owner decisions; this tool implements none of them.
