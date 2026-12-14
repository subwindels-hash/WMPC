#!/usr/bin/env bash
# Build the protocol runners from source; install system dependencies separately.
set -euo pipefail
cd "$(dirname "$0")/.."
php -r 'exit(PHP_VERSION_ID >= 80100 && extension_loaded("sodium") ? 0 : 1);'
python3 -c 'from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey'
mvn -q -B -f java/pom.xml dependency:copy-dependencies -DincludeArtifactIds=gson
mkdir -p java/target/classes
javac --release 17 -encoding UTF-8 -cp 'java/target/dependency/*' -d java/target/classes \
  java/src/main/java/com/windels/wmpc/sdk/*.java java/examples/InstallationExample.java licensing/JavaRunner.java licensing/JavaSandbox.java
dotnet build licensing/dotnet/Runner.csproj --configuration Release
