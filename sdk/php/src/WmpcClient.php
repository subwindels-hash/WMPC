<?php

declare(strict_types=1);

namespace Windels\Wmpc;

/**
 * WMPC SDK runtime — hand-written (only src/WmpcOperations.php is generated).
 * Zero-dependency: uses HTTP stream contexts, no composer packages required.
 */
final class WmpcClient
{
    private string $token = '';
    private string $tenantId = '';

    public function __construct(private string $baseUrl = 'http://localhost:5000')
    {
        $this->baseUrl = rtrim($baseUrl, '/');
    }

    public function setToken(string $token): void
    {
        $this->token = $token;
    }

    public function setTenantId(string $tenantId): void
    {
        $this->tenantId = $tenantId;
    }

    /**
     * Perform an HTTP request.
     *
     * @param array<string, mixed> $pathParams URL-encoded into {name} placeholders
     * @param array<string, mixed> $query      null values are skipped
     */
    public function request(string $method, string $path, array $pathParams = [], array $query = [], mixed $body = null): mixed
    {
        foreach ($pathParams as $key => $value) {
            $path = str_replace('{' . $key . '}', rawurlencode((string) $value), $path);
        }
        $query = array_filter($query, static fn ($v) => $v !== null);
        $qs = $query !== [] ? '?' . http_build_query($query) : '';
        $url = $this->baseUrl . $path . $qs;

        $headers = ['Accept: application/json'];
        if ($this->token !== '') {
            $headers[] = 'Authorization: Bearer ' . $this->token;
        }
        if ($this->tenantId !== '') {
            $headers[] = 'X-Tenant-ID: ' . $this->tenantId;
        }
        $content = null;
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
            $content = json_encode($body, JSON_THROW_ON_ERROR);
        }

        $context = stream_context_create([
            'http' => [
                'method' => $method,
                'header' => implode("\r\n", $headers),
                'content' => $content,
                'ignore_errors' => true,
                'timeout' => 60,
            ],
        ]);

        $raw = @file_get_contents($url, false, $context);
        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('#^HTTP/\S+\s+(\d+)#', $line, $m)) {
                $status = (int) $m[1];
                break;
            }
        }
        if ($status === 0) {
            $lastError = error_get_last();
            throw new WmpcApiException(0, 'NETWORK_ERROR', 'Request failed: ' . ($lastError['message'] ?? 'unknown error'));
        }
        if ($status >= 400) {
            $payload = json_decode((string) $raw, true) ?? [];
            throw new WmpcApiException(
                $status,
                (string) ($payload['code'] ?? 'HTTP_ERROR'),
                (string) ($payload['message'] ?? $raw),
            );
        }
        if ($raw === false || $raw === '') {
            return null;
        }
        return json_decode($raw, true) ?? $raw;
    }
}
