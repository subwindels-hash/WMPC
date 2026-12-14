<?php
// Private fixture only. Pipe signed requests to the existing loopback harness.
declare(strict_types=1);
if (PHP_SAPI !== "cli") exit(1);
use Windels\Wmpc\InstallationClient;

function emit(array $value): void {
    fwrite(STDOUT, json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . "\n");
    fflush(STDOUT);
}
function readMessage(): mixed {
    $line = fgets(STDIN);
    if ($line === false) throw new RuntimeException('Closed');
    return json_decode($line, true, 32, JSON_THROW_ON_ERROR);
}
function transport(string $url, array $headers, string $body, int $limit): array {
    emit(['request' => compact('url', 'headers', 'body')]);
    $reply = readMessage();
    if (!is_array($reply)) throw new RuntimeException('Unavailable');
    $bytes = base64_decode($reply['body'], true);
    if ($bytes === false || strlen($bytes) > $limit) throw new RuntimeException('Invalid response');
    return [$reply['status'], $bytes];
}
$config = readMessage();
$useWordPress = isset($argv[1]);
$https = !$useWordPress && preg_match('~^https://127\.0\.0\.1:\d+$~D', $config['origin']);
if (!$https && $config['origin'] !== 'https://sandbox.windels.invalid') exit(1);
if ($useWordPress) {
    require __DIR__ . '/wordpress_sandbox.php';
} else {
    require __DIR__ . '/../php/src/InstallationClient.php';
    $keys = sodium_crypto_sign_keypair();
    $config['publicKey'] = sodium_bin2base64(sodium_crypto_sign_publickey($keys), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
    $client = new InstallationClient($config,
        static fn(string $bytes) => sodium_crypto_sign_detached($bytes, sodium_crypto_sign_secretkey($keys)), $https ? null : transport(...));
    $descriptor = $client->descriptor();
}
emit(['result' => $descriptor]);
while (($line = fgets(STDIN)) !== false) {
    [$method, $args] = json_decode($line, true, 32, JSON_THROW_ON_ERROR);
    try {
        $result = $useWordPress ? siteInvoke($method, $args) : match ($method) {
            'activate' => $client->activate(...$args),
            'check' => $client->check(...$args),
            'release' => $client->release(...$args),
            'download' => $client->downloadUpdate(...$args),
        };
        if (isset($result['bytes'])) $result['bytes'] = base64_encode($result['bytes']);
        emit(['result' => $result]);
    } catch (RuntimeException) {
        emit(['error' => true]);
    }
}
