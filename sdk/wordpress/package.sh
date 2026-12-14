#!/usr/bin/env bash
# Assemble only the adapter and the canonical installation client, never fixtures.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/windels-licensing"
cp windels-licensing.php Updater.php ../php/src/InstallationClient.php "$work/windels-licensing/"
(cd "$work" && zip -q -X - windels-licensing/*.php)
