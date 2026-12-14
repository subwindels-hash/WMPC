<?php
// Real WordPress bootstrap. No wp-config, remote host, mail, cron or shared database.
declare(strict_types=1);
if (PHP_SAPI !== "cli") exit(1);
use Windels\WordPress\SiteLicense;

function verifySite(bool $condition): void {
    if (!$condition) throw new LogicException('Site assertion failed');
}
$local = __DIR__ . '/../../backend/.local/';
verifySite((bool) preg_match('#^/tmp/windels-sandbox-\w+/(single|network|restore)/wp$#D', getcwd()));
// Core writes .maintenance under ABSPATH; always keep that root disposable.
define('ABSPATH', dirname(getcwd()) . '/core/');
define('WP_CONTENT_DIR', getcwd());
$setup = ($argv[1] ?? '') === 'setup';
$network = ($argv[1] ?? '') === 'network';
define('WP_INSTALLING', $setup);
define('WP_ADMIN', true);
define('FS_METHOD', 'direct');
if ($network) {
    define('MULTISITE', true);
    define('SUBDOMAIN_INSTALL', false);
    define('DOMAIN_CURRENT_SITE', 'sdk.windels.invalid');
    define('PATH_CURRENT_SITE', '/');
    define('SITE_ID_CURRENT_SITE', 1);
    define('BLOG_ID_CURRENT_SITE', 1);
}
define('WP_HTTP_BLOCK_EXTERNAL', true);
define('DISABLE_WP_CRON', true);
define('AUTOMATIC_UPDATER_DISABLED', true);
define('DB_NAME', 'sandbox');
define('DB_USER', '');
define('DB_PASSWORD', '');
define('DB_HOST', '');
define('WP_TEMP_DIR', getcwd());
$table_prefix = 'lab_';
$_SERVER += ['HTTP_HOST' => 'sdk.windels.invalid', 'SERVER_NAME' => 'sdk.windels.invalid',
    'REMOTE_ADDR' => '127.0.0.1', 'SERVER_PORT' => '443', 'HTTPS' => 'on', 'REQUEST_URI' => '/', 'REQUEST_METHOD' => 'GET',
    'SERVER_PROTOCOL' => 'HTTP/1.1', 'PHP_SELF' => '/index.php'];
if ($setup) {
    verifySite(mkdir(ABSPATH, 0700));
    foreach (['index.php', 'wp-settings.php', 'wp-admin', 'wp-includes'] as $part) {
        verifySite(symlink(realpath($local . 'wordpress/' . $part), ABSPATH . $part));
    }
    mkdir('plugins');
    mkdir('themes');
    symlink(realpath($local . 'sqlite-database-integration'), 'plugins/sqlite-database-integration');
    copy('plugins/sqlite-database-integration/db.copy', 'db.php');
    $zip = new ZipArchive();
    verifySite($zip->open('../plugin.zip') === true && $zip->extractTo('plugins'));
    $zip->close();
}
function wp_mail(...$args) { return true; }
require ABSPATH . 'wp-settings.php';
require_once ABSPATH . 'wp-admin/includes/upgrade.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once ABSPATH . 'wp-admin/includes/template.php';
add_filter('pre_http_request', static function ($pre, $args, $url) {
    if (preg_match('#^https?://api\.wordpress\.org/(plugins|themes)/update-check/#', $url, $match)) {
        return ['response' => ['code' => 200], 'headers' => [], 'body' => wp_json_encode([
            $match[1] => [], 'no_update' => [], 'translations' => [],
        ])];
    }
    if (!str_starts_with($url, 'https://sandbox.windels.invalid/api/v1/licensing/')) return new WP_Error('blocked');
    verifySite($args['method'] === 'POST' && $args['sslverify'] && $args['redirection'] === 0
        && $args['reject_unsafe_urls'] && $args['timeout'] === 10 && !$args['decompress']);
    [$code, $body] = transport($url, $args['headers'], $args['body'], $args['limit_response_size'] - 1);
    return ['response' => ['code' => $code], 'body' => $body, 'headers' => []];
}, 10, 3);
if ($setup) {
    $site = wp_install('Sandbox', 'owner', 'owner@example.invalid', false, '', bin2hex(random_bytes(32)));
    wp_installing(false);
    wp_set_current_user($site['user_id']);
    update_option('home', 'https://sdk.windels.invalid');
    update_option('siteurl', 'https://sdk.windels.invalid');
    if (($argv[2] ?? '') === 'network') {
        foreach ($wpdb->tables('ms_global') as $name => $table) $wpdb->$name = $table;
        install_network();
        verifySite(populate_network(1, 'sdk.windels.invalid', 'owner@example.invalid', 'Sandbox') === true);
    }
    exit(0);
}
wp_set_current_user(1);
require __DIR__ . '/wordpress_updates.php';
$plugin = 'windels-licensing/windels-licensing.php';
verifySite(activate_plugin($plugin, '', $network) === null && is_plugin_active($plugin));
if ($network) {
    $second = wpmu_create_blog(DOMAIN_CURRENT_SITE, '/second/', 'Second', 1);
    wp_installing(false); // Leave site provisioning before core checks for updates.
    verifySite(is_int($second) && $second > 1);
}

define('WINDELS_RECOVERY', ($argv[1] ?? '') === 'restore');
define('WINDELS_SITE', $config + ['version' => '1.0.0']);
define('WINDELS_SIGNING_ROOT', bin2hex(random_bytes(32)));
const SITE_OPTION = 'windels_installation_v1';
function sitePage(): string {
    ob_start();
    SiteLicense::page();
    return ob_get_clean();
}
function siteDescriptor(): array {
    if (get_option(SITE_OPTION) === false) {
        $page = sitePage();
        verifySite(get_option(SITE_OPTION) === false && preg_match('/name="_wpnonce" value="([a-z0-9]+)"/', $page, $nonce) === 1);
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_wpnonce' => $nonce[1]];
        verifySite(str_contains(sitePage(), 'Site registration updated.'));
        $_POST = [];
        $_SERVER['REQUEST_METHOD'] = 'GET';
    }
    verifySite(preg_match('#<pre>([^<]+)</pre>#', sitePage(), $match) === 1);
    return json_decode(html_entity_decode($match[1]), true, 8, JSON_THROW_ON_ERROR);
}
function refuseSubmission(array $post): void {
    try {
        SiteLicense::submit($post);
    } catch (RuntimeException) { return; }
    throw new LogicException('Unexpected admin operation');
}
$descriptor = siteDescriptor();
verifySite($descriptor['host'] === 'sdk.windels.invalid' && $descriptor === siteDescriptor());
verifySite(!isset(wp_load_alloptions()[SITE_OPTION]));
$subscriber = wp_insert_user(['user_login' => 'reader', 'user_pass' => bin2hex(random_bytes(32)), 'role' => 'subscriber']);
verifySite(is_int($subscriber));
$activationForm = ['_wpnonce' => wp_create_nonce('activate:' . $descriptor['installationId'])];
if ($network) {
    switch_to_blog($second);
    verifySite(get_option(SITE_OPTION) === false);
    update_option('home', 'https://sdk.windels.invalid/second/');
    $other = siteDescriptor();
    verifySite($descriptor['installationId'] !== $other['installationId'] && $descriptor['publicKey'] !== $other['publicKey']);
    restore_current_blog();
    verifySite(siteDescriptor() === $descriptor);
}
function siteInvoke(string $method, array $args): mixed {
    global $subscriber, $activationForm, $network, $second, $other;
    switch ($method) {
        case 'activate':
            $form = $activationForm + ['approval' => wp_slash(json_encode($args[0], JSON_THROW_ON_ERROR))];
            refuseSubmission(['_wpnonce' => 'invalid'] + $form);
            wp_set_current_user($subscriber);
            verifySite(sitePage() === '');
            refuseSubmission(['_wpnonce' => wp_create_nonce('activate:' . get_option(SITE_OPTION)['id'])] + $form);
            wp_set_current_user(1);
            SiteLicense::submit($form);
            $state = get_option(SITE_OPTION);
            verifySite(array_keys($state) === ['scope', 'id', 'binding', 'releaseId']);
            verifySite(!str_contains(serialize($state), $args[0]['challenge']) && !isset(wp_load_alloptions()[SITE_OPTION]));
            refuseSubmission(['_wpnonce' => wp_create_nonce('activate:' . get_option(SITE_OPTION)['id'])] + $form);
            update_option('home', 'https://moved.windels.invalid');
            verifySite(SiteLicense::check() === ['use' => 'unavailable'] && str_contains(sitePage(), 'My Licenses'));
            update_option('home', 'https://sdk.windels.invalid');
            if ($network) {
                switch_to_blog($second);
                verifySite(siteDescriptor() === $other && SiteLicense::check() === ['use' => 'unavailable']);
                restore_current_blog();
            }
            return $state['binding'];
        case 'snapshot': return get_option(SITE_OPTION);
        case 'restore':
            verifySite(WINDELS_RECOVERY);
            update_option('home', 'https://moved.windels.invalid');
            update_option(SITE_OPTION, $args[0], false);
            verifySite(SiteLicense::check() === ['use' => 'unavailable']);
            $page = sitePage();
            verifySite(str_contains($page, $args[0]['id']) && preg_match('#<pre>([^<]+)</pre>#', $page, $match) === 1);
            return json_decode(html_entity_decode($match[1]), true, 8, JSON_THROW_ON_ERROR);
        case 'replace':
            $old = get_option(SITE_OPTION);
            verifySite(preg_match('/name="_windels_replace" value="([a-z0-9]+)"/', sitePage(), $nonce) === 1);
            $form = ['operation' => 'replace', '_windels_replace' => $nonce[1],
                'approval' => wp_slash(json_encode($args[0], JSON_THROW_ON_ERROR))];
            refuseSubmission(['_windels_replace' => 'invalid'] + $form);
            try { SiteLicense::submit($form); } catch (RuntimeException $error) {
                verifySite(get_option(SITE_OPTION) === $old);
                throw $error;
            }
            $current = get_option(SITE_OPTION);
            verifySite($current['id'] !== $old['id'] && !isset(wp_load_alloptions()[SITE_OPTION]));
            verifySite(!str_contains(serialize($current), $args[0]['challenge']));
            refuseSubmission($form);
            return $current['binding'];
        case 'archive': return sampleArchive();
        case 'offer': return refreshSample()['new_version'] ?? null;
        case 'upgrade': return upgradeSample($args[0]);
        case 'check': return SiteLicense::check();
        case 'offline':
            $page = sitePage();
            verifySite(str_contains($page, 'Use: unavailable') && str_contains($page, 'Release this site'));
            try { SiteLicense::download(); } catch (RuntimeException) { return true; }
            throw new LogicException('Unexpected offline download');
        case 'download': return SiteLicense::download();
        case 'release':
            $state = get_option(SITE_OPTION);
            SiteLicense::submit(['_wpnonce' => wp_create_nonce('release:' . $state['id'])]);
            verifySite(get_option(SITE_OPTION) === false);
            update_option('home', 'https://moved.windels.invalid');
            $new = siteDescriptor();
            verifySite($new['host'] === 'moved.windels.invalid' && $new['installationId'] !== $state['id']);
            return null;
    }
    throw new LogicException('Unknown site operation');
}
