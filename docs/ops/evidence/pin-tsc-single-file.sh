#!/usr/bin/env bash
# For each pinned file: type-check the HEAD blob and the pinned blob (single file, same tsconfig), count diagnostics in that file.
cd /tmp/pinTS/backend
declare -A PINCOMMIT=( [src/config/database.ts]=e62117ca [src/middleware/developerApiAuth.middleware.ts]=b0c046e7 [src/services/event.service.ts]=1e96f0d3 [src/services/order.service.ts]=6c7345ec [src/services/product.service.ts]=1e96f0d3 [src/services/auth.service.ts]=e62117ca )
for f in "${!PINCOMMIT[@]}"; do
  c=${PINCOMMIT[$f]}
  for variant in head pinned; do
    if [ $variant = head ]; then git -C /home/user/WMPC show "HEAD:backend/$f" > "$f";
    else git -C /home/user/WMPC show "${c}:backend/$f" > "$f"; fi
    cat > tsconfig.pin.json <<JSON
{ "extends": "./tsconfig.json", "compilerOptions": { "noEmit": true, "skipLibCheck": true, "noResolve": true, "types": [] }, "files": ["$f"], "include": [] }
JSON
    timeout 600 npx tsc -p tsconfig.pin.json > /tmp/pcli/pin_${variant}_$(basename $f).log 2>&1
    total=$(grep -c "error TS" /tmp/pcli/pin_${variant}_$(basename $f).log)
    own=$(grep "error TS" /tmp/pcli/pin_${variant}_$(basename $f).log | grep "^$f" | grep -vc "TS2307\|TS2792\|TS2688")
    codes=$(grep "^$f" /tmp/pcli/pin_${variant}_$(basename $f).log | grep -o "error TS[0-9]*" | sort | uniq -c | tr -s ' ' | tr '\n' ' ')
    echo "$f | $variant | errors-in-file=$own (all-diagnostics=$total) | $codes"
  done
  git -C /home/user/WMPC show "HEAD:backend/$f" > "$f"
done
