<?php

declare(strict_types=1);

namespace Windels\Wmpc;

use Closure;
use RuntimeException;
use Throwable;

final class InstallationResponseRejected extends RuntimeException
{
    public function __construct(public readonly int $status) { parent::__construct('Licensing operation rejected'); }
}

/** Server-side installation client. The host owns the Ed25519 signing handle. */
final class InstallationClient
{
    private const ERROR = 'Licensing operation unavailable';
    private const UUID = '/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D';
    private const VERSION = '/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/D';
    private const HEX = '/^[a-f0-9]{64}$/D';
    private readonly Closure $send;

    public function __construct(
        private readonly array $config,
        private readonly Closure $sign,
        ?Closure $send = null
    ) {
        self::ensure(self::matches('/^https:\/\/[a-z0-9.-]+(:\d+)?$/D', $config['origin'] ?? null)
            && self::matches(self::UUID, $config['installationId'] ?? null)
            && in_array($config['environment'] ?? null, ['PRODUCTION','STAGING','DEVELOPMENT','LOCALHOST'], true)
            && (!array_key_exists('host', $config) || self::matches('/^[a-z0-9.-]{1,253}$/D', $config['host'])));
        foreach (['tenantId', 'productId'] as $field) {
            self::ensure(is_int($config[$field] ?? null) && $config[$field] > 0);
        }
        self::publicKey($config['publicKey'] ?? null);
        if (isset($config['offlineLease'])) {
            $offline = $config['offlineLease'];
            self::ensure(is_array($offline) && ($offline['load'] ?? null) instanceof Closure
                && ($offline['save'] ?? null) instanceof Closure);
            self::publicKey($offline['publicKey'] ?? null);
        }
        $this->send = $send ?? self::curlPost(...);
    }

    private static function ensure(bool $condition): void
    {
        if (!$condition) throw new RuntimeException(self::ERROR);
    }

    private static function matches(string $pattern, mixed $value): bool
    {
        return is_string($value) && preg_match($pattern, $value) === 1;
    }

    private static function publicKey(mixed $value): string
    {
        self::ensure(self::matches('/^[A-Za-z0-9_-]{43}$/D', $value));
        $encoded = strtr($value, '-_', '+/') . '=';
        $bytes = base64_decode($encoded, true);
        self::ensure(is_string($bytes) && base64_encode($bytes) === $encoded);
        return $bytes;
    }

    public static function requestId(): string
    {
        $hex = bin2hex(random_bytes(16));
        $hex[12] = '4';
        $hex[16] = dechex((hexdec($hex[16]) & 3) | 8);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split($hex, 4));
    }

    public function descriptor(): array
    {
        return array_intersect_key($this->config, array_flip(['productId','installationId','publicKey','environment','host']));
    }

    /** Pass InstallationClient::wordpress(...) as the third constructor argument in WordPress. */
    public static function wordpress(string $url, array $headers, string $body, int $limit): array
    {
        $response = wp_safe_remote_post($url, [
            'headers' => $headers, 'body' => $body, 'data_format' => 'body',
            'sslverify' => true, 'redirection' => 0, 'timeout' => 10,
            'limit_response_size' => $limit + 1, 'decompress' => false,
        ]);
        self::ensure(!is_wp_error($response));
        return [wp_remote_retrieve_response_code($response), wp_remote_retrieve_body($response)];
    }

    private static function curlPost(string $url, array $headers, string $body, int $limit): array
    {
        $curl = curl_init($url);
        $lines = [];
        foreach ($headers as $key => $value) $lines[] = "$key: $value";
        $bytes = '';
        self::ensure(curl_setopt_array($curl, [
            CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $lines,
            CURLOPT_TIMEOUT => 10, CURLOPT_FOLLOWLOCATION => false, CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_WRITEFUNCTION => static function ($handle, $chunk) use (&$bytes, $limit) {
                if (strlen($bytes) + strlen($chunk) > $limit) return 0;
                $bytes .= $chunk;
                return strlen($chunk);
            },
        ]));
        self::ensure(curl_exec($curl) === true);
        return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $bytes];
    }

    private function post(string $path, string $id, array $body, string $token, ?int $size = null): array|string
    {
        self::ensure(self::matches(self::UUID, $id) && self::matches(self::UUID, $token));
        $tenant = $this->config['tenantId'];
        $url = $this->config['origin'] . '/api/v1/licensing' . $path;
        $text = json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $digest = 'sha-256=:' . base64_encode(hash('sha256', $text, true)) . ':';
        $now = time();
        $nonce = self::requestId();
        $params = '("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key")'
            . ';created=' . $now . ';expires=' . ($now + 60) . ';nonce="' . $nonce . '";keyid="' . $id . '";alg="ed25519"';
        $base = implode("\n", [
            '"@method": POST', '"@target-uri": ' . $url, '"content-digest": ' . $digest,
            '"x-tenant-id": ' . $tenant, '"idempotency-key": ' . $token, '"@signature-params": ' . $params,
        ]);
        $signature = ($this->sign)($base);
        self::ensure(is_string($signature) && strlen($signature) === 64);
        $headers = [
            'Content-Type' => 'application/json', 'X-Tenant-ID' => (string)$tenant,
            'Idempotency-Key' => $token, 'Content-Digest' => $digest,
            'Signature-Input' => 'sig1=' . $params, 'Signature' => 'sig1=:' . base64_encode($signature) . ':',
        ];
        [$status, $bytes] = ($this->send)($url, $headers, $text, $size ?? 131072);
        if ($status !== ($path === '/activations' ? 201 : 200)) throw new InstallationResponseRejected((int)$status);
        self::ensure(is_string($bytes));
        if ($size !== null) {
            self::ensure(strlen($bytes) === $size);
            return $bytes;
        }
        self::ensure(strlen($bytes) <= 131072);
        $envelope = json_decode($bytes, true, 32, JSON_THROW_ON_ERROR);
        self::ensure(($envelope['success'] ?? null) === true && is_array($envelope['data'] ?? null));
        return $envelope['data'];
    }

    public function activate(array $pairing, string $token): array
    {
        try {
            $c = $this->config;
            foreach (['tenantId', 'productId', 'installationId'] as $field) {
                self::ensure(($pairing[$field] ?? null) === $c[$field]);
            }
            self::ensure(($pairing['canonicalTarget'] ?? null) === ($c['host'] ?? 'device:' . $c['installationId'])
                && self::matches(self::UUID, $pairing['pairingId'] ?? null)
                && self::matches(self::HEX, $pairing['challenge'] ?? null));
            $link = $pairing['replacement'] ?? null;
            if (array_key_exists('replacement', $pairing)) {
                self::ensure(is_array($link) && count($link) === 2 && self::matches(self::UUID, $link['activationId'] ?? null)
                    && ($link['environment'] ?? null) === $c['environment']);
            }
            $d = $this->post('/activations', $pairing['pairingId'], [
                'pairingId' => $pairing['pairingId'], 'installationId' => $c['installationId'],
                'productId' => $c['productId'], 'challenge' => $pairing['challenge'],
                ...($link === null ? [] : ['replacement' => $link]),
            ], $token);
            self::ensure(($d['decision']['productId'] ?? null) === $c['productId']
                && self::matches(self::UUID, $d['activationId'] ?? null)
                && self::matches(self::UUID, $d['decision']['licenseId'] ?? null));
            return ['licenseId' => $d['decision']['licenseId'], 'activationId' => $d['activationId']];
        } catch (Throwable) { throw new RuntimeException(self::ERROR); }
    }

    private function offlineDecision(array $binding): ?array
    {
        $store = $this->config['offlineLease'] ?? null;
        if (!is_array($store)) return null;
        try {
            $cached = ($store['load'])();
            self::ensure(is_array($cached) && is_string($cached['manifest'] ?? null)
                && self::matches('/^[A-Za-z0-9+\/]{86}==$/D', $cached['signature'] ?? null)
                && is_string($cached['expiresAt'] ?? null));
            $signature = base64_decode($cached['signature'], true);
            self::ensure(is_string($signature) && base64_encode($signature) === $cached['signature']
                && sodium_crypto_sign_verify_detached($signature, $cached['manifest'], self::publicKey($store['publicKey'])));
            $payload = json_decode($cached['manifest'], true, 16, JSON_THROW_ON_ERROR);
            $decision = $payload['decision'] ?? null;
            $issued = strtotime($payload['issuedAt'] ?? '');
            $expires = strtotime($payload['expiresAt'] ?? '');
            $now = time();
            self::ensure(($payload['version'] ?? null) === 1 && ($payload['tenantId'] ?? null) === $this->config['tenantId']
                && ($payload['productId'] ?? null) === $this->config['productId']
                && ($payload['licenseId'] ?? null) === ($binding['licenseId'] ?? null)
                && ($payload['activationId'] ?? null) === ($binding['activationId'] ?? null)
                && is_array($decision) && ($decision['use'] ?? null) === 'allow'
                && is_bool($decision['support'] ?? null) && is_bool($decision['updates'] ?? null)
                && is_int($issued) && is_int($expires) && $issued <= $now + 300 && $expires > $issued
                && $expires - $issued <= 86400 && $now < $expires && $cached['expiresAt'] === ($payload['expiresAt'] ?? null));
            return ['use' => 'allow', 'support' => $decision['support'], 'updates' => $decision['updates']];
        } catch (Throwable) { return null; }
    }

    public function check(array $binding, string $installedVersion): array
    {
        $serverResponded = false;
        try {
            $activationId = $binding['activationId'] ?? '';
            $productId = $this->config['productId'];
            self::ensure(self::matches(self::UUID, $binding['licenseId'] ?? null)
                && strlen($installedVersion) > 0 && strlen($installedVersion) <= 80);
            $d = $this->post('/installations/check', $activationId, compact('activationId','productId','installedVersion'), self::requestId());
            $serverResponded = true;
            self::ensure(($d['productId'] ?? null) === $productId
                && ($d['licenseId'] ?? null) === $binding['licenseId'] && is_array($d['activation'] ?? null) && is_array($d['use'] ?? null));
            $support = $d['support']['allowed'] ?? null;
            $updates = $d['updates']['allowed'] ?? null;
            self::ensure(is_bool($support) && is_bool($updates));
            $valid = $d['activation']['bindingValid'] ?? null;
            $allowed = $d['use']['allowed'] ?? null;
            self::ensure(is_bool($valid) && is_bool($allowed));
            $use = $valid === false || $allowed === false ? 'deny' : 'allow';
            self::ensure($use === 'deny' || ($valid === true && $allowed === true && ($d['status'] ?? null) === 'ACTIVE'));
            $store = $this->config['offlineLease'] ?? null;
            if (is_array($store)) {
                $lease = $d['offlineLease'] ?? null;
                if ($use === 'allow' && is_array($lease)) {
                    self::ensure(is_string($lease['manifest'] ?? null) && is_string($lease['signature'] ?? null)
                        && is_string($lease['expiresAt'] ?? null));
                    ($store['save'])($lease);
                } else {
                    try { ($store['save'])(null); } catch (Throwable) {}
                }
            }
            return compact('use','support','updates');
        } catch (InstallationResponseRejected $error) {
            if ($error->status >= 400 && $error->status < 500 && $error->status !== 429) {
                $store = $this->config['offlineLease'] ?? null;
                if (is_array($store)) try { ($store['save'])(null); } catch (Throwable) {}
                return ['use' => 'deny', 'support' => false, 'updates' => false];
            }
        } catch (Throwable) {
            if ($serverResponded) return ['use' => 'unavailable'];
        }
        $offline = $this->offlineDecision($binding);
        return $offline ?? ['use' => 'unavailable'];
    }

    public function release(array $binding, string $reason, string $token): void
    {
        try {
            $id = $binding['activationId'] ?? '';
            self::ensure(strlen(trim($reason)) >= 3 && strlen(trim($reason)) <= 500);
            $d = $this->post("/activations/$id/deactivate", $id, compact('reason'), $token);
            self::ensure(is_string($d['closedAt'] ?? null) && strtotime($d['closedAt']) !== false);
        } catch (Throwable) { throw new RuntimeException(self::ERROR); }
    }

    private function manifest(array $d, string $installed, string $pin, string $channel): array
    {
        self::ensure(is_string($d['manifest'] ?? null) && self::matches('/^[A-Za-z0-9+\/]{86}==$/D', $d['signature'] ?? null));
        $sig = base64_decode($d['signature'], true);
        self::ensure(base64_encode($sig) === $d['signature']
            && sodium_crypto_sign_verify_detached($sig, $d['manifest'], self::publicKey($pin)));
        $m = json_decode($d['manifest'], true, 32, JSON_THROW_ON_ERROR);
        self::ensure(($m['keyId'] ?? null) === 'windels-v1' && ($m['tenantId'] ?? null) === $this->config['tenantId']
            && ($m['productId'] ?? null) === $this->config['productId'] && ($m['channel'] ?? null) === $channel
            && self::matches(self::UUID, $m['versionId'] ?? null) && self::matches(self::VERSION, $m['version'] ?? null)
            && version_compare($m['version'], $installed, '>') && array_key_exists('minimumVersion', $m)
            && ($m['minimumVersion'] === null || (self::matches(self::VERSION, $m['minimumVersion']) && version_compare($installed, $m['minimumVersion'], '>=')))
            && is_int($m['size'] ?? null) && $m['size'] > 0 && $m['size'] <= 16777216 && self::matches(self::HEX, $m['sha256'] ?? null)
            && is_int($m['sequence'] ?? null) && $m['sequence'] > 0 && ($d['latest']['withdrawn'] ?? null) === false);
        foreach (['sequence','versionId','channel','version','minimumVersion'] as $field) {
            self::ensure(array_key_exists($field, $d['latest']) && $m[$field] === $d['latest'][$field]);
        }
        return $m;
    }

    private static function summary(array $m): array
    {
        return ['version' => $m['version'], 'versionId' => $m['versionId'], 'sha256' => $m['sha256']];
    }

    /** Verify availability without issuing or consuming a download grant. */
    public function previewUpdate(array $binding, string $installedVersion, string $pinnedKey, string $channel = 'stable'): ?array
    {
        $m = $this->verifiedUpdate($binding, $installedVersion, $pinnedKey, $channel);
        return $m === null ? null : self::summary($m);
    }

    private function verifiedUpdate(array $binding, string $installedVersion, string $pinnedKey, string $channel = 'stable'): ?array
    {
        try {
            $activationId = $binding['activationId'] ?? '';
            $licenseId = $binding['licenseId'] ?? null;
            $productId = $this->config['productId'];
            self::ensure(self::matches(self::UUID, $licenseId) && self::matches(self::VERSION, $installedVersion)
                && in_array($channel, ['stable','beta'], true));
            self::publicKey($pinnedKey);
            $d = $this->post('/updates/check', $activationId, compact('activationId','productId','installedVersion','channel'), self::requestId());
            foreach (['available','compatible','eligible'] as $field) self::ensure(is_bool($d[$field] ?? null));
            self::ensure(($d['updates']['allowed'] ?? null) === $d['eligible']);
            if (!$d['available'] || !$d['compatible'] || !$d['eligible']) return null;
            return $this->manifest($d, $installedVersion, $pinnedKey, $channel);
        } catch (Throwable) { throw new RuntimeException(self::ERROR); }
    }

    /** Revalidate a previously displayed release before requesting its grant. */
    public function downloadUpdate(array $binding, string $installedVersion, string $pinnedKey,
        string $channel = 'stable', ?array $expected = null): ?array
    {
        try {
            $m = $this->verifiedUpdate($binding, $installedVersion, $pinnedKey, $channel);
            if ($m === null) return null;
            if ($expected !== null) self::ensure(self::summary($m) === $expected);
            $activationId = $binding['activationId'];
            $licenseId = $binding['licenseId'];
            $versionId = $m['versionId'];
            $g = $this->post('/downloads', $activationId, compact('licenseId','versionId','activationId'), self::requestId());
            foreach (['size','sha256','version'] as $field) self::ensure(($g[$field] ?? null) === $m[$field]);
            $grant = $g['grant'] ?? null;
            self::ensure(self::matches(self::HEX, $grant));
            $bytes = $this->post('/downloads/consume', $activationId, compact('grant','activationId'), self::requestId(), $m['size']);
            self::ensure(hash('sha256', $bytes) === $m['sha256']);
            return ['version' => $m['version'], 'bytes' => $bytes];
        } catch (Throwable) { throw new RuntimeException(self::ERROR); }
    }
}
