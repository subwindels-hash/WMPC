<?php

declare(strict_types=1);

use Windels\Wmpc\InstallationClient;

require __DIR__ . '/../src/InstallationClient.php';
require __DIR__ . '/../examples/wordpress.php';

// The harness sends only synthetic cases and ephemeral public release pins.
$suite = json_decode(file_get_contents('php://stdin'), true, 32, JSON_THROW_ON_ERROR);
$key = sodium_crypto_sign_keypair();
$publicKey = rtrim(strtr(base64_encode(sodium_crypto_sign_publickey($key)), '+/', '-_'), '=');
$transcript = [];
function check(bool $ok): void {
    if (!$ok) throw new LogicException('Unexpected SDK result');
}
function wp_safe_remote_post($url, $options) {
    global $transcript, $replies;
    check($options['sslverify'] && !$options['redirection'] && $options['timeout'] === 10);
    $transcript[] = [$url, $options['headers'], $options['body']];
    $reply = array_shift($replies);
    if (!$reply) throw new RuntimeException('synthetic private transport detail');
    $reply[1] = substr($reply[1], 0, $options['limit_response_size']);
    return $reply;
}
function is_wp_error($response) { return false; }
function wp_remote_retrieve_response_code($response) { return $response[0]; }
function wp_remote_retrieve_body($response) { return $response[1]; }
$client = Example\Licensing\connect($suite['config'] + compact('publicKey'),
    static fn(string $message) => sodium_crypto_sign_detached($message, sodium_crypto_sign_secretkey($key)));
check($client->descriptor()['publicKey'] === $publicKey);
foreach ($suite['cases'] as $case) {
    $replies = $case['replies'];
    try {
        $result = $client->{$case['method']}(...$case['args']);
    } catch (RuntimeException $error) {
        check($error->getMessage() === 'Licensing operation unavailable' && $error->getPrevious() === null);
        $result = 'error';
    }
    if ($result !== $case['expected'] || $replies !== []) throw new LogicException('Failed: ' . $case['name']);
}
echo json_encode(compact('publicKey', 'transcript'), JSON_THROW_ON_ERROR);
