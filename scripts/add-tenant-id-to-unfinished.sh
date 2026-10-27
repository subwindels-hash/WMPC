#!/bin/bash

# Script to add tenant_id to all unfinished models (models without tenant_id)
# This script identifies models without tenant_id and adds it with proper indexing

# Resolve the repository from this script's own location: the historical copy
# hardcoded an absolute path from the pre-rename checkout (/home/user/SHOP), so
# running it in this repository edited nothing and silently reported success.
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# This script used to carry its own copy of the schema-rewriting logic. That copy
# was wrong in two ways: it built its search string as
# f"model {name} {{\n{body}\n}}" (the parsed body already ends with a newline),
# so `content.replace(...)` matched nothing and the script printed
# "Added tenant_id to <model>" while writing an unchanged schema; and its
# hard-coded finished-model list had drifted from the schema, so models such as
# the OAuth/challenge tables were reported as missing tenant_id even though they
# are platform-global by design.
#
# There is now ONE implementation (scripts/add-tenant-to-all-models.py) with an
# explicit, justified exclusion list. This wrapper keeps the historical entry
# point and forwards to it. Dry run by default; `--write` applies the change.
echo "Delegating to scripts/add-tenant-to-all-models.py ..."
exec python3 "$REPO_ROOT/scripts/add-tenant-to-all-models.py" "$@"
