#!/usr/bin/env bash
# Read-only: maps each mismatched fingerprint pin to the commit/blob whose SHA-256 equals the pin,
# and reports the current HEAD blob. Usage: bash docs/ops/evidence/pin-blob-map.sh
set -u
cd "$(git rev-parse --show-toplevel)"
PINS=backend/docs/api-reference-review.json
FILES="src/config/database.ts src/middleware/developerApiAuth.middleware.ts src/services/event.service.ts src/services/order.service.ts src/services/product.service.ts src/services/auth.service.ts"
for f in $FILES; do
  rel="backend/$f"
  pin=$(node -e "const p=require('./$PINS');console.log(p['$f'] ?? '')" 2>/dev/null)
  head_blob=$(git rev-parse "HEAD:$rel")
  head_sha=$(git show "HEAD:$rel" | sha256sum | cut -d' ' -f1)
  match="NONE"
  for c in $(git log --format=%H -- "$rel"); do
    s=$(git show "$c:$rel" | sha256sum | cut -d' ' -f1)
    if [ "$s" = "$pin" ]; then match="$(git rev-parse --short "$c") blob=$(git rev-parse "$c:$rel")"; break; fi
  done
  echo "$f"
  echo "  pin        = ${pin:0:16}…"
  echo "  HEAD blob  = $head_blob  sha256=${head_sha:0:16}…  matches pin: $([ "$head_sha" = "$pin" ] && echo yes || echo no)"
  echo "  pinned at  = $match"
done
