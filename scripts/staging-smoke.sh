#!/usr/bin/env bash
set -euo pipefail

: "${STAGING_URL:?STAGING_URL is required}"
base="${STAGING_URL%/}"

retry() {
  local attempts=12 delay=10
  for ((i=1; i<=attempts; i++)); do
    if "$@"; then return 0; fi
    if (( i == attempts )); then return 1; fi
    sleep "$delay"
  done
}

health_file="$(mktemp)"
headers_file="$(mktemp)"
trap 'rm -f "$health_file" "$headers_file"' EXIT

retry curl --fail --silent --show-error --max-time 15 \
  -D "$headers_file" -o "$health_file" "$base/health"

grep -Eq '"success"[[:space:]]*:[[:space:]]*true' "$health_file"
grep -Eqi '^x-content-type-options:[[:space:]]*nosniff' "$headers_file"
grep -Eqi '^x-frame-options:' "$headers_file"

retry curl --fail --silent --show-error --max-time 20 -o /dev/null "$base/"

# The API must be routed to Express rather than swallowed by the frontend.
status="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 15 "$base/api/v1/__staging_route_probe__")"
[[ "$status" == "404" ]]

echo "Staging smoke tests passed: health, TLS endpoint, security headers, frontend and API routing."
