<?php

declare(strict_types=1);

namespace Windels\Wmpc;

/** Raised for non-2xx responses (and network failures with status 0). */
final class WmpcApiException extends \RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $code,
        string $message,
    ) {
        parent::__construct($message);
    }
}
