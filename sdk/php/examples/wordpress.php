<?php
namespace Example\Licensing;

use Windels\Wmpc\InstallationClient;

// Load the SDK with Composer. The host signer returns 64 raw bytes.
function connect(array $config, \Closure $sign): InstallationClient {
    return new InstallationClient($config, $sign, InstallationClient::wordpress(...));
}

// Use the descriptor in My Licenses first. Save the returned binding.
function pair(InstallationClient $client, array $approval, string $requestId): array {
    return $client->activate($approval, $requestId);
}

function check(InstallationClient $client, array $binding): string {
    $decision = $client->check($binding, '1.2.0');
    return $decision['use']; // allow | deny | unavailable
}
