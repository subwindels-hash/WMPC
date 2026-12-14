<?php
declare(strict_types=1);

// Exercise the PSR-4 mapping from the extracted ZIP without a registry.
use Windels\Wmpc\{InstallationClient, WmpcApiException, WmpcClient, WmpcOperations};

$manifest = json_decode(file_get_contents('composer.json'), true, 32, JSON_THROW_ON_ERROR);
$prefix = 'Windels\\Wmpc\\';
$base = $manifest['autoload']['psr-4'][$prefix];
if ($base !== 'src/') exit(1);
spl_autoload_register(static function (string $name) use ($prefix, $base): void {
    if (str_starts_with($name, $prefix)) require $base . substr($name, strlen($prefix)) . '.php';
});
new WmpcOperations(new WmpcClient());
$error = new WmpcApiException(410, 'EXPIRED', 'Expired');
if (!class_exists(InstallationClient::class) || $error->status !== 410 || $error->apiCode !== 'EXPIRED') exit(1);
