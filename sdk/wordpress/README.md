# Windels Licensing for WordPress · development adapter

This is a server-side bridge for **one product per installation**, not an owner login, a public release, an offline license or a stand-alone installer. The optional update bridge hands verified archives to WordPress core. It uses the [PHP installation client](../php/src/InstallationClient.php) without a separate verifier. WordPress itself is never conditioned on an entitlement.

## Build and install on an isolated test host

From the repository root with Bash and Info-ZIP:

```sh
bash sdk/wordpress/package.sh > /tmp/windels-licensing.zip
unzip -t /tmp/windels-licensing.zip
```

The ZIP contains only the adapter, updater and canonical SDK client. Use **Plugins → Add Plugin → Upload Plugin** on a clean test host. Require PHP ≥8.1 with native Sodium, HTTPS, and a trusted WordPress HTTP stack. Do not mix incompatible versions of the SDK class in other plugins. The [local lab](../../docs/licensing/developer-sandbox.md#run-php-and-wordpress) builds and activates this ZIP automatically; its private `.invalid` origin is **not** a public API for a separate site.

Configure the host outside the database, before loading WordPress. Example for a controlled staging host with operator-supplied values (no defaults):

```php
define('WINDELS_SIGNING_ROOT', getenv('SITE_LICENSE_ROOT_HEX'));
define('WINDELS_SITE', [
    'tenantId' => (int) getenv('SITE_LICENSE_TENANT'),
    'productId' => (int) getenv('SITE_LICENSE_PRODUCT'),
    'origin' => getenv('SITE_LICENSE_HTTPS_ORIGIN'), // origin only; no trailing slash
    'environment' => 'STAGING',
    'version' => '1.0.0', // actual installed product version, NOT this bridge's version
    'pin' => getenv('SITE_LICENSE_RELEASE_PIN'),
]);
```

Provision a unique random 32-byte signing root encoded as 64 lowercase hex characters, independent of the pinned `windels-v1` public release key (raw Ed25519, unpadded base64url). Protect, back up and restore the root separately. Do not put it in a package or copy it to a staging clone. All code running in this PHP process must be trusted. No protection against a hostile site operator, a complete clone including the signing root, or a plugin recording HTTP traffic is implied.

## Pair, use and release

1. A site administrator opens **Settings → Windels Licensing → Prepare this site** on the final HTTPS domain. Send the public descriptor to the owner. The owner approves it with the existing authenticated pairing API described in the [installation guide](../licensing/README.md).
2. Paste only the response's **data object** into the activation form. Do not paste the owner token, license key or outer envelope. If a reply is lost, retry the same approval while valid. Do not start concurrent changes. The plugin does not save the challenge or any positive decision.
3. Inside a trusted product, call `\Windels\WordPress\SiteLicense::check()` when a protected operation needs a fresh decision. Gate use on `use === 'allow'`; do not infer support or update rights. An absent adapter or `unavailable` is not authorization. Keep administration, export, backups and recovery accessible. Avoid site-wide request hooks or loops.
4. For an explicitly requested download, check the caller's platform permissions and nonce first. `\Windels\WordPress\SiteLicense::download()` checks use and update rights, then verifies eligibility, a compatible newer signed manifest, grant, size and SHA-256. It returns `null` if not applicable or `['version' => ..., 'bytes' => ...]`. Catch `Throwable` at the host boundary and show only a generic retry message. Do not automatically retry a transfer. Never publish a package URL, unpack or execute the bytes here. This direct method does not call the core upgrader. The optional integration below is separate.
5. **Release this site** before changing host, path, tenant, product, environment, origin or signing root. After confirmation move the site, prepare a new descriptor and obtain new approval. If already moved, a reply was lost, or the root changed, reconcile the original slot with the owner in My Licenses. Restore the old configuration for release if possible. Never delete the local option as a substitute for server-side release.

Network activation loads the code, not a shared entitlement. Visit each site's Settings separately. The site ID and path separate sites even on a subdirectory network; server-side product and slot rules still apply. Ordinary plugin deactivation or removal makes **no** remote change and preserves `windels_installation_v1` for recovery. Release each site first for a clean uninstall. Domain matching uses the configured HTTPS home, not a visitor's Host header; it is not DNS ownership proof.

## Opt-in core updates

**Development hosts only.** Leave `WINDELS_UPDATE` undefined for registration and direct downloads only. For automatic discovery on a test host use WordPress ≥6.6 with native PHP ZIP and a private temporary directory, and configure **one** separately installed target before WordPress loads plugins. Use a trusted dedicated product, not a shared directory, symlink, the licensing bridge itself or an extension from another update feed. The installed extension and each subsequent package must declare `Update URI: false` and a numeric three-part `Version` in the main header.

```php
// Choose one. The target is the plugin basename or theme stylesheet slug.
define('WINDELS_UPDATE', ['kind' => 'plugin', 'target' => 'example/example.php']);
// define('WINDELS_UPDATE', ['kind' => 'theme', 'target' => 'example']);
```

- The installed header now supplies the version for licensing operations. `WINDELS_SITE` still requires a valid version. On **Dashboard → Updates**, check again. The bridge replaces only the mapped offer on normal WordPress refresh. A fresh eligible decision and a signed stable release are required. No download is charged for discovery. A missing offer is not proof of expiry: check Settings, the mapping and host configuration.
- Use core's normal Update action or explicitly enable auto-updates for that item in WordPress. The bridge never changes that choice. An opaque `windels-release:` reference is not a URL, a grant or an entitlement. Core download requests for the configured target must present the matching reference, updater type and backup metadata. The bridge repeats the online rights and release checks and verifies that the selected version, release ID and digest still match before requesting a grant. No fallback to a different package during an outage.
- On multisite, **network-activate** the bridge, add `'network' => true` to the mapping and pair the main site of the main network. Operate from that site's network administration. Shared filesystem updates affect the entire network; enable only where the product agreement permits this. Other sites cannot authorize the update. Each site still needs its own use entitlement. Multi-network installations are outside this preview.
- Package only the exact target directory. Include the mapped main plugin file, or `style.css` and `index.php` for a classic theme. Use ordinary unencrypted stored/deflated ZIPs, ASCII file names using letters, digits, `_`, `-` and internal dots, no links, hidden files or duplicate paths. Limits: 16 MiB download, 64 MiB expanded, 2,000 entries and 240 bytes per path. The preview rejects declared plugin dependencies, child themes, mismatched versions, and unmet WordPress/PHP minimums. These checks are not a code audit. Only install releases from a trusted publisher.
- Keep independent file and database backups. A transfer can count even if a later compatibility check or installation fails. WordPress handles its temporary backup and restoration on supported failures. Inspect the resulting files, version and download history before any retry. No automatic reproduction of a consumed grant, transactional database rollback, crash recovery or guarantee about active plugin behavior. Serialize maintenance and avoid simultaneous updates from other tools.
- Enforcement applies only to the mapped native upgrade flow while the bridge is loaded. It is not a filesystem lock or control over manual ZIP uploads, direct file changes, other plugins or an administrator who disables it. Remove stale update offers by refreshing after a configuration change.

## Recover a lost or moved installation

Version 0.3.0 adds an **optional local pilot** with [linked replacement approvals](../../docs/licensing/api.md#linked-installation-recovery--developmenttest-pilot). The service operator must enroll the exact test tenant/product. Set `define('WINDELS_RECOVERY', true);` on the trusted destination before plugins load. It enables the form, not a release privilege. Do not enable it on an untrusted copy.

1. **Identify the old installation.** In My Licenses → Installations compare the full installation ID, hostname and environment. If the source is offline the owner can still select **Deactivate** and provide a reason. This cancels pending pairings on the license. Other active sites stay connected. Do not release during an ordinary outage.
2. **Prepare the destination.** Configure the correct tenant, product, HTTPS home, API origin, pin and permitted environment. Use a separately provisioned random signing root; do not transfer signing material from a lost host. Keep the original site offline where possible. For a restored database open **Settings → Windels Licensing → Recover a moved or restored site**, even if the old scope fails. For a fresh installation with no previous option use **Prepare this site** instead.
3. **Authorize the move.** In the original license's released entry select **Pair replacement**. Enter the fresh public descriptor fields, select the destination environment deliberately and enter the license key **only in My Licenses**. Confirm the domain and installation. Paste the response data into the destination replacement form, or the normal activation form for an empty site. The destination signs the redemption. The previous local binding is not overwritten until success. A failed attempt never reactivates the old server slot.
4. **Verify.** Refresh My Licenses. Compare the successor reference, destination and active count. Check use, support and updates independently. If the reply is lost, retain the approval and retry it unchanged with the same root and configuration. If the response itself is lost, inspect history before requesting another pairing. A recorded successor must be reconciled first; do not delete the old option, repeatedly consume slots or bypass review. Escalate inconsistent records to the operator.

The replacement descriptor is stable for a given original activation, root and destination scope. No challenge, new secret or pending approval is persisted. A cloned database alone does not prove entitlement. An identical clone with the same root and scope cannot be distinguished from the source by this mechanism. Revoke access to the old host and use remote release; rotate compromised credentials separately. This process authorizes a new binding, not a data migration, DNS ownership check or license transfer.
