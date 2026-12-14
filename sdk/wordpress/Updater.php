<?php
declare(strict_types=1);
namespace Windels\WordPress;

use RuntimeException;
use Throwable;
use WP_Error;
use ZipArchive;

defined('ABSPATH') || exit;

/** Opt-in bridge for one directory-based extension. Core owns the install and rollback. */
final class Updater
{
    private const PREFIX = 'windels-release:';
    private static string $kind;
    private static string $target;
    private static string $slug;

    public static function register(): void
    {
        if (!defined('WINDELS_UPDATE') || !is_array(WINDELS_UPDATE)) return;
        $kind = WINDELS_UPDATE['kind'] ?? '';
        $target = WINDELS_UPDATE['target'] ?? '';
        if (!in_array($kind, ['plugin', 'theme'], true) || !is_string($target)) return;
        $pattern = $kind === 'plugin' ? '#^([a-z0-9][a-z0-9_-]*)/[a-z0-9_-]+\.php$#D' : '#^([a-z0-9][a-z0-9_-]*)$#D';
        if (!preg_match($pattern, $target, $match) || $match[1] === 'windels-licensing') return;
        self::$kind = $kind;
        self::$target = $target;
        self::$slug = $match[1];
        add_filter("pre_set_site_transient_update_{$kind}s", self::discover(...), PHP_INT_MAX);
        add_filter('upgrader_pre_download', self::package(...), PHP_INT_MAX, 4);
    }

    private static function requireValid(bool $ok): void
    {
        if (!$ok) throw new RuntimeException('Unsupported update');
    }

    private static function entry(): string
    {
        return self::$kind === 'plugin' ? self::$target : self::$target . '/style.css';
    }

    public static function installedVersion(): string
    {
        $root = self::$kind === 'plugin' ? WP_PLUGIN_DIR : get_theme_root(self::$target);
        $path = $root . '/' . self::entry();
        self::requireValid(is_file($path) && !is_link($root . '/' . self::$slug) && !is_link($path));
        $headers = get_file_data($path, ['version' => 'Version', 'uri' => 'Update URI']);
        self::requireValid($headers['uri'] === 'false');
        $version = $headers['version'];
        self::requireValid((bool) preg_match('/^\d+\.\d+\.\d+$/D', $version));
        return $version;
    }

    private static function authority(): bool
    {
        if (!is_wp_version_compatible('6.6')) return false;
        if (!is_multisite()) return true;
        return (WINDELS_UPDATE['network'] ?? false) === true && is_main_network() && is_main_site()
            && isset(get_site_option('active_sitewide_plugins', [])[plugin_basename(__DIR__ . '/windels-licensing.php')]);
    }

    private static function reference(array $release): string
    {
        return self::PREFIX . hash('sha256', wp_json_encode([self::$kind, self::$target, $release]));
    }

    public static function discover(mixed $updates): mixed
    {
        if (!is_object($updates) || !is_array($updates->response ?? null)) return $updates;
        unset($updates->response[self::$target]);
        try {
            if (!self::authority() || !class_exists(ZipArchive::class)) return $updates;
            $release = SiteLicense::preview();
            if (!$release) return $updates;
            $item = [self::$kind => self::$target, 'slug' => self::$slug, 'url' => '',
                'new_version' => $release['version'], 'package' => self::reference($release)];
            unset($updates->no_update[self::$target]);
            $updates->response[self::$target] = self::$kind === 'plugin' ? (object) $item : $item;
        } catch (Throwable) {
            // An unverified response must not leave an old package on offer.
        }
        return $updates;
    }

    public static function package(mixed $reply, mixed $package, mixed $upgrader, array $extra): mixed
    {
        $managed = ($extra[self::$kind] ?? null) === self::$target;
        if (!$managed && !(is_string($package) && str_starts_with($package, self::PREFIX))) return $reply;
        $path = false;
        try {
            self::requireValid($managed && $reply === false && self::authority() && class_exists(ZipArchive::class)
                && ($extra['temp_backup']['slug'] ?? null) === self::$slug
                && ($extra['temp_backup']['dir'] ?? null) === self::$kind . 's'
                && (self::$kind === 'plugin' ? $upgrader instanceof \Plugin_Upgrader : $upgrader instanceof \Theme_Upgrader)
                && is_string($package) && str_starts_with($package, self::PREFIX));
            $release = SiteLicense::preview();
            self::requireValid($release !== null && $package === self::reference($release));
            $result = SiteLicense::download($release);
            self::requireValid($result !== null);
            $path = wp_tempnam(self::$slug . '.zip');
            self::requireValid($path !== false && chmod($path, 0600)
                && file_put_contents($path, $result['bytes'], LOCK_EX) === strlen($result['bytes'])
                && hash_file('sha256', $path) === $release['sha256']);
            self::validateArchive($path, $release['version']);
            return $path; // Core deletes the temporary file after unpacking.
        } catch (Throwable) {
            if ($path !== false && is_file($path)) unlink($path);
            return new WP_Error('windels_update_unavailable', 'Windels could not verify this update. Refresh and check the site license.');
        }
    }

    /** Accept a bounded ZIP with one exact root, regular files and no dependencies. */
    public static function validateArchive(string $path, string $version): void
    {
        $zip = new ZipArchive();
        self::requireValid($zip->open($path, ZipArchive::CHECKCONS | ZipArchive::RDONLY) === true);
        try {
            self::requireValid($zip->numFiles > 0 && $zip->numFiles <= 2000);
            $total = 0;
            $seen = [];
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $info = $zip->statIndex($i);
                $name = $info['name'];
                $directory = str_ends_with($name, '/');
                $key = strtolower(rtrim($name, '/'));
                $total += $info['size'];
                self::requireValid($total <= 67108864 && strlen($name) <= 240 && !isset($seen[$key])
                    && str_starts_with($name, self::$slug . '/')
                    && preg_match('#^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*/?$#D', $name)
                    && in_array($info['comp_method'], [ZipArchive::CM_STORE, ZipArchive::CM_DEFLATE], true)
                    && ($info['encryption_method'] ?? -1) === ZipArchive::EM_NONE
                    && $zip->getExternalAttributesIndex($i, $os, $attr)
                    && in_array(($attr >> 16) & 0170000, [0, $directory ? 0040000 : 0100000], true));
                $seen[$key] = true;
            }
            $header = $zip->getFromName(self::entry(), 8192);
            self::requireValid(is_string($header));
            $field = static function (string $label) use ($header): string {
                preg_match('/^[ \t\/*#@]*' . $label . ':(.*)$/mi', str_replace("\r", "\n", $header), $match);
                return trim($match[1] ?? '');
            };
            self::requireValid($field('Version') === $version && $field(ucfirst(self::$kind) . ' Name') !== ''
                && $field('Update URI') === 'false' && $field('Requires Plugins') === '' && $field('Template') === ''
                && is_wp_version_compatible($field('Requires at least')) && is_php_version_compatible($field('Requires PHP')));
            if (self::$kind === 'theme') self::requireValid($zip->locateName(self::$slug . '/index.php') !== false);
        } finally {
            $zip->close();
        }
    }
}
