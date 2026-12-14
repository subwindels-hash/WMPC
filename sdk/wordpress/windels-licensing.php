<?php
/**
 * Plugin Name: Windels Licensing (development)
 * Description: Pair this site with one Windels product under Settings → Windels Licensing.
 * Version: 0.3.0
 * Requires PHP: 8.1
 * Update URI: false
 */
declare(strict_types=1);
namespace Windels\WordPress;

use RuntimeException;
use Throwable;
use Windels\Wmpc\InstallationClient as Client;

defined('ABSPATH') || exit;

final class SiteLicense
{
    private const OPTION = 'windels_installation_v1';

    // Resolve on every operation, including after switch_to_blog().
    private static function installation(bool $create = false, bool $replace = false): array
    {
        if (!extension_loaded('sodium') || !defined('WINDELS_SITE') || !defined('WINDELS_SIGNING_ROOT')
            || !is_array(WINDELS_SITE) || array_diff(['tenantId', 'productId', 'origin', 'environment', 'version', 'pin'], array_keys(WINDELS_SITE))
            || !is_string(WINDELS_SITE['pin']) || !preg_match('/^[A-Za-z0-9_-]{43}$/D', WINDELS_SITE['pin'])
            || !is_string(WINDELS_SITE['version']) || !preg_match('/^\d+\.\d+\.\d+$/D', WINDELS_SITE['version'])
            || !is_string(WINDELS_SIGNING_ROOT) || !preg_match('/^[0-9a-f]{64}$/D', WINDELS_SIGNING_ROOT)) {
            throw new RuntimeException('Configuration required');
        }
        if (!class_exists(Client::class)) require_once __DIR__ . '/InstallationClient.php';
        $home = wp_parse_url((string) get_option('home'));
        if (($home['scheme'] ?? '') !== 'https' || empty($home['host'])) throw new RuntimeException();
        $config = [
            'tenantId' => WINDELS_SITE['tenantId'], 'productId' => WINDELS_SITE['productId'],
            'origin' => WINDELS_SITE['origin'], 'environment' => WINDELS_SITE['environment'],
            'host' => strtolower($home['host']),
        ];
        $scope = hash('sha256', json_encode([$config, get_current_blog_id(), $home['path'] ?? '/',
            $home['port'] ?? 443], JSON_THROW_ON_ERROR));
        $state = get_option(self::OPTION);
        $prepare = $state === false && $create;
        if ($prepare) $state = ['scope' => $scope, 'id' => Client::requestId()];
        if ($replace) {
            if (!isset($state['binding']['activationId'])) throw new RuntimeException();
            // Stable across reloads and lost responses without persisting a second
            // signer or overwriting the current installation before approval.
            $hex = hash_hmac('sha256', 'replacement:v1:' . $scope . ':' . $state['binding']['activationId'],
                hex2bin(WINDELS_SIGNING_ROOT));
            $hex[12] = '4';
            $hex[16] = dechex((hexdec($hex[16]) & 3) | 8);
            $state = ['scope' => $scope, 'id' => vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(substr($hex, 0, 32), 4))];
        }
        if (($state['scope'] ?? null) !== $scope) throw new RuntimeException('Site mismatch');
        $config['installationId'] = $state['id'];
        $seed = hash_hmac('sha256', 'windels/v1:' . $scope . ':' . $state['id'], hex2bin(WINDELS_SIGNING_ROOT), true);
        $keys = sodium_crypto_sign_seed_keypair($seed);
        $config['publicKey'] = sodium_bin2base64(sodium_crypto_sign_publickey($keys), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
        $client = new Client($config, static fn(string $bytes) =>
            sodium_crypto_sign_detached($bytes, sodium_crypto_sign_secretkey($keys)), Client::wordpress(...));
        if ($prepare && !add_option(self::OPTION, $state, '', false)) throw new RuntimeException();
        return [$client, $state];
    }

    private static function version(): string
    {
        return defined('WINDELS_UPDATE') ? Updater::installedVersion() : WINDELS_SITE['version'];
    }

    public static function check(): array
    {
        try {
            [$client, $state] = self::installation();
            if (isset($state['binding'])) return $client->check($state['binding'], self::version());
        } catch (Throwable) {}
        return ['use' => 'unavailable'];
    }

    public static function preview(): ?array
    {
        return self::releaseData(true, null);
    }

    public static function download(?array $expected = null): ?array
    {
        return self::releaseData(false, $expected);
    }

    private static function releaseData(bool $preview, ?array $expected): ?array
    {
        [$client, $state] = self::installation();
        if (!isset($state['binding'])) throw new RuntimeException('Not paired');
        $decision = $client->check($state['binding'], self::version());
        if ($decision['use'] === 'unavailable') throw new RuntimeException('Unavailable');
        if ($decision['use'] !== 'allow' || !$decision['updates']) return null;
        if ($preview) return $client->previewUpdate($state['binding'], self::version(), WINDELS_SITE['pin']);
        return $client->downloadUpdate($state['binding'], self::version(), WINDELS_SITE['pin'], 'stable', $expected);
    }

    public static function submit(array $post): void
    {
        if (!current_user_can('manage_options')) throw new RuntimeException();
        if (get_option(self::OPTION) === false) {
            if (!is_string($post['_wpnonce'] ?? null) || !wp_verify_nonce($post['_wpnonce'], 'prepare:' . get_current_blog_id())) {
                throw new RuntimeException();
            }
            self::installation(true);
            return;
        }
        if (($post['operation'] ?? '') === 'replace') {
            if (!defined('WINDELS_RECOVERY') || WINDELS_RECOVERY !== true) throw new RuntimeException();
            $old = get_option(self::OPTION);
            [$client, $state] = self::installation(false, true);
            if (!is_string($post['_windels_replace'] ?? null) || !wp_verify_nonce($post['_windels_replace'], 'replace:' . $state['id'])) {
                throw new RuntimeException();
            }
            $approval = self::approval($post);
            if (($approval['replacement']['activationId'] ?? null) !== $old['binding']['activationId']) {
                throw new RuntimeException();
            }
            $binding = $client->activate($approval, $approval['pairingId']);
            if ($binding['licenseId'] !== $old['binding']['licenseId'] || get_option(self::OPTION) !== $old
                || !update_option(self::OPTION, $state + ['binding' => $binding, 'releaseId' => Client::requestId()], false)) {
                throw new RuntimeException();
            }
            return;
        }
        [$client, $state] = self::installation();
        $action = isset($state['binding']) ? 'release' : 'activate';
        if (!is_string($post['_wpnonce'] ?? null) || !wp_verify_nonce($post['_wpnonce'], $action . ':' . $state['id'])) {
            throw new RuntimeException();
        }
        if ($action === 'release') {
            $client->release($state['binding'], 'Administrator released site', $state['releaseId']);
            if (get_option(self::OPTION) !== $state || !delete_option(self::OPTION)) throw new RuntimeException();
            return;
        }
        $approval = self::approval($post);
        $binding = $client->activate($approval, $approval['pairingId']);
        if (get_option(self::OPTION) !== $state || !update_option(self::OPTION,
            $state + ['binding' => $binding, 'releaseId' => Client::requestId()], false)) throw new RuntimeException();
    }

    private static function approval(array $post): array
    {
        $raw = $post['approval'] ?? null;
        if (!is_string($raw) || strlen($raw) > 8192) throw new RuntimeException();
        $approval = json_decode(wp_unslash($raw), true, 8, JSON_THROW_ON_ERROR);
        // Same approved challenge reuses its UUID after a lost reply. Never save the challenge.
        if (!is_array($approval) || !is_string($approval['pairingId'] ?? null)) throw new RuntimeException();
        return $approval;
    }

    private static function replacementForm(): void
    {
        $old = get_option(self::OPTION);
        if (!isset($old['binding']) || !defined('WINDELS_RECOVERY') || WINDELS_RECOVERY !== true) return;
        try {
            [$candidate, $state] = self::installation(false, true);
        } catch (Throwable) { return; }
        echo '<details><summary>Recover a moved or restored site</summary>'
            . '<p>In My Licenses → Installations, match the old installation ID <code>' . esc_html($old['id'])
            . '</code>. Deactivate that installation first, then choose Pair replacement for the released entry. '
            . 'Review the new domain and environment before approving. This form cannot release a slot.</p>'
            . '<p>Replacement descriptor</p><pre>' . esc_html(wp_json_encode($candidate->descriptor())) . '</pre>'
            . '<form method="post" autocomplete="off"><input type="hidden" name="operation" value="replace">';
        wp_nonce_field('replace:' . $state['id'], '_windels_replace', false, true);
        echo '<label for="windels-replacement">Replacement response JSON (not a license key)</label><br>'
            . '<textarea required id="windels-replacement" name="approval" rows="6" class="large-text code" maxlength="8192" spellcheck="false"></textarea>';
        submit_button('Activate replacement');
        echo '</form></details>';
    }

    public static function page(): void
    {
        if (!current_user_can('manage_options')) return;
        echo '<div class="wrap"><h1>Windels Licensing</h1>';
        try {
            if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
                self::submit($_POST);
                echo '<p role="status">Site registration updated.</p>';
            }
            if (get_option(self::OPTION) === false) {
                echo '<p>No site registration. Prepare the descriptor on the final HTTPS domain.</p><form method="post">';
                wp_nonce_field('prepare:' . get_current_blog_id());
                submit_button('Prepare this site');
                echo '</form></div>';
                return;
            }
            [$client, $state] = self::installation();
            $bound = isset($state['binding']);
            $action = $bound ? 'release' : 'activate';
            echo '<form method="post" autocomplete="off">';
            wp_nonce_field($action . ':' . $state['id']);
            if ($bound) {
                $decision = self::check();
                echo '<p>Use: ' . esc_html($decision['use']) . '</p>';
                foreach (['support', 'updates'] as $right) {
                    if (isset($decision[$right])) echo '<p>' . esc_html(ucfirst($right)) . ': ' . ($decision[$right] ? 'yes' : 'no') . '</p>';
                }
                echo '<p>Release before moving the site or removing this plugin.</p>';
                submit_button('Release this site', 'secondary');
            } else {
                echo '<p>Give this public descriptor to the license owner for approval.</p><pre>'
                    . esc_html(wp_json_encode($client->descriptor())) . '</pre>';
                echo '<label for="windels-approval">Pairing response JSON (never enter a license key)</label><br>'
                    . '<textarea required id="windels-approval" name="approval" rows="6" class="large-text code" maxlength="8192" spellcheck="false"></textarea>';
                submit_button('Activate this site');
            }
            echo '</form>';
        } catch (Throwable) {
            echo '<p role="alert">Could not complete the request. Check site configuration, domain and approval. Reload before retrying. If the site moved, reconcile the original activation in My Licenses.</p>';
        }
        self::replacementForm();
        echo '</div>';
    }
}

add_action('admin_menu', static function (): void {
    add_options_page('Windels Licensing', 'Windels Licensing', 'manage_options', 'windels-licensing', SiteLicense::page(...));
});

require_once __DIR__ . '/Updater.php';
Updater::register();
