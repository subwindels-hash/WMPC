<?php
declare(strict_types=1);
use Windels\WordPress\Updater;
if (PHP_SAPI !== 'cli' || !defined('WP_CONTENT_DIR')) exit(1);

require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
require_once ABSPATH . 'wp-admin/includes/theme.php';
require_once ABSPATH . 'wp-admin/includes/update.php';
const SAMPLE = 'windels-sample';
define('WINDELS_UPDATE', $network
    ? ['kind' => 'theme', 'target' => SAMPLE, 'network' => true]
    : ['kind' => 'plugin', 'target' => SAMPLE . '/sample.php']);
function sampleFiles(string $version): array {
    $header = "/*\n" . ucfirst(WINDELS_UPDATE['kind']) . " Name: Inert example\nVersion: $version\nUpdate URI: false\n*/\n";
    return WINDELS_UPDATE['kind'] === 'theme'
        ? ['style.css' => $header, 'index.php' => "<?php // Inactive sample\n"]
        : ['sample.php' => "<?php\n" . $header];
}
$directory = WP_CONTENT_DIR . '/' . WINDELS_UPDATE['kind'] . 's/' . SAMPLE;
verifySite(mkdir($directory, 0700, true));
foreach (sampleFiles('1.0.0') as $file => $data) file_put_contents("$directory/$file", $data);

function sampleArchive(): string {
    foreach (['wrong-root', 'wrong-version', 'requires-newer-php', 'requires-newer-core', 'dependency'] as $invalid) {
        $path = WP_CONTENT_DIR . '/unsupported.zip';
        $bad = new ZipArchive();
        verifySite($bad->open($path, ZipArchive::CREATE) === true);
        foreach (sampleFiles($invalid === 'wrong-version' ? '1.0.1' : '1.1.0') as $file => $data) {
            $root = $invalid === 'wrong-root' ? 'other' : SAMPLE;
            $data .= match ($invalid) {
                'requires-newer-php' => "Requires PHP: 99.0\n",
                'requires-newer-core' => "Requires at least: 99.0\n",
                'dependency' => "Requires Plugins: other\n",
                default => '',
            };
            $bad->addFromString($root . '/' . $file, $data);
        }
        verifySite($bad->close());
        try {
            Updater::validateArchive($path, '1.1.0');
            throw new LogicException('Unsupported archive accepted');
        } catch (RuntimeException) {
            unlink($path);
        }
    }
    $zip = new ZipArchive();
    $path = WP_CONTENT_DIR . '/sample.zip';
    verifySite($zip->open($path, ZipArchive::CREATE) === true);
    foreach (sampleFiles('1.1.0') as $file => $data) $zip->addFromString(SAMPLE . '/' . $file, $data);
    verifySite($zip->close());
    $bytes = file_get_contents($path);
    unlink($path);
    return base64_encode($bytes);
}
function refreshSample(): ?array {
    $key = 'update_' . WINDELS_UPDATE['kind'] . 's';
    $target = WINDELS_UPDATE['target'];
    $updates = (object) ['response' => [$target => ['package' => 'foreign'], 'unrelated' => 'unchanged']];
    set_site_transient($key, $updates);
    $current = get_site_transient($key);
    verifySite($current->response['unrelated'] === 'unchanged');
    // Run core discovery too, with a deliberately empty WordPress.org catalog.
    delete_site_transient($key);
    if (WINDELS_UPDATE['kind'] === 'plugin') wp_clean_plugins_cache(false);
    else wp_clean_themes_cache(false);
    if (WINDELS_UPDATE['kind'] === 'plugin') wp_update_plugins();
    else wp_update_themes();
    $current = get_site_transient($key);
    verifySite(is_array($current->response ?? null));
    verifySite(($current->checked[$target] ?? null) === Updater::installedVersion());
    if (!isset($current->response[$target])) return null;
    $item = (array) $current->response[$target];
    verifySite(preg_match('/^windels-release:[a-f0-9]{64}$/D', $item['package']) === 1);
    return $item;
}
function upgradeSample(string $action): string {
    global $second, $network, $directory;
    $theme = WINDELS_UPDATE['kind'] === 'theme';
    $type = WINDELS_UPDATE['kind'];
    $target = WINDELS_UPDATE['target'];
    $extra = [$type => $target, 'temp_backup' => ['slug' => SAMPLE, 'dir' => $type . 's']];
    $skin = new Automatic_Upgrader_Skin();
    $core = $theme ? new Theme_Upgrader($skin) : new Plugin_Upgrader($skin);
    $current = get_site_transient("update_{$type}s");
    $package = ((array) $current->response[$target])['package'];
    if ($action === 'deny') {
        verifySite(is_wp_error($core->download_package($package, false, $extra)));
        return Updater::installedVersion();
    }
    verifySite(is_wp_error($core->download_package('https://other.invalid/file.zip', false, $extra)));
    verifySite(is_wp_error($core->download_package($package . 'changed', false, $extra)));
    verifySite(apply_filters('upgrader_pre_download', false, 'unrelated', $core, []) === false);
    if ($network) {
        switch_to_blog($second);
        verifySite(is_wp_error($core->download_package($package, false, $extra)));
        restore_current_blog();
    }
    $fail = static fn() => new WP_Error('sample_failure', 'Intentional rollback');
    if ($action === 'rollback') add_filter('upgrader_post_install', $fail, 99);
    if ($action === 'install') {
        // Only this synthetic item, only for the duration of the direct core call.
        $automatic = new WP_Automatic_Updater();
        $offer = (object) $current->response[$target];
        add_filter('automatic_updater_disabled', '__return_false');
        try {
            verifySite($automatic->update($type, $offer) === false);
            update_site_option("auto_update_{$type}s", [$target]);
            $result = $automatic->update($type, $offer);
            verifySite(!is_file(ABSPATH . '.maintenance'));
        } finally {
            delete_site_option("auto_update_{$type}s");
            remove_filter('automatic_updater_disabled', '__return_false');
        }
    } else {
        $result = $core->upgrade($target);
    }
    remove_filter('upgrader_post_install', $fail, 99);
    verifySite(Updater::installedVersion() === '1.1.0');
    if ($action === 'rollback') {
        verifySite(is_wp_error($result) && $result->get_error_code() === 'sample_failure');
        verifySite(remove_action('shutdown', [$core, 'restore_temp_backup'], 10));
        verifySite($core->restore_temp_backup() === true);
    } else {
        verifySite($result === true);
    }
    $version = $action === 'rollback' ? '1.0.0' : '1.1.0';
    foreach (sampleFiles($version) as $file => $data) verifySite(file_get_contents("$directory/$file") === $data);
    return Updater::installedVersion();
}
