#!/usr/bin/env bash
set -euo pipefail

# Applies the required WMPC CI checks to main. The caller needs repository
# Administration:write and a GitHub plan that supports protected branches.
# Usage: scripts/configure-main-protection.sh [owner/repository]

repo="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

cat <<'JSON' | gh api --method PUT "repos/${repo}/branches/main/protection" --input -
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "Backend gates (baseline, typecheck, lint, drift guards, tests)",
      "Frontend gates (lint, typecheck, drift guards, build)",
      "Mobile gates (lint, typecheck, tests)",
      "Dependency + security audit (committed exceptions registry)",
      "Secret scanning (gitleaks, full history)",
      "Tenant isolation evidence (real PostgreSQL 17)",
      "Production release gate (13 criteria)"
    ]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 1,
    "require_last_push_approval": true
  },
  "restrictions": null,
  "required_conversation_resolution": true,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "block_creations": false,
  "required_linear_history": false,
  "lock_branch": false,
  "allow_fork_syncing": true
}
JSON

echo "Applied main protection to ${repo}."
