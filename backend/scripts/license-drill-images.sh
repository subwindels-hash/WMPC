#!/usr/bin/env bash
# Linux only. Use already approved, local Compose images; do not start containers,
# pull images, or rely on a running application or monitoring stack.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -s) == Linux ]] || { echo 'Linux required' >&2; exit 2; }
command -v docker >/dev/null || { echo 'Docker required for extraction' >&2; exit 2; }
umask 077
bin=$(mktemp -d)
container=''
cleanup() {
  if [[ -n $container ]]; then docker rm -v "$container" >/dev/null || true; fi
  rm -rf -- "$bin"
}
trap cleanup EXIT
extract() {
  local service=$1 binary image
  shift
  image=$(node -e 'const config = require("yaml").parse(require("fs").readFileSync("../docker-compose.yml", "utf8")); console.log(config.services[process.argv[1]].image)' "$service")
  container=$(docker create --pull=never --network=none "$image")
  for binary in "$@"; do
    docker cp -L "$container:/bin/$binary" "$bin/$binary"
    chmod 700 "$bin/$binary"
  done
  docker rm -v "$container" >/dev/null
  container=''
}
extract node-exporter node_exporter
extract alertmanager alertmanager amtool
extract prometheus prometheus promtool
export PATH="$bin:$PATH"
# Keep stdout reserved for the single success JSON; failures propagate.
{
  amtool check-config ../infra/observability/alertmanager/alertmanager.yml
  promtool check rules ../infra/observability/prometheus/licensing/alerts.yml
  node --import tsx scripts/license-rule-cases.ts > "$bin/cases.yml"
  promtool test rules "$bin/cases.yml"
} >&2
npm run -s license:drill
