#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${GITHUB_REF:?GITHUB_REF is required}"

if [ "$GITHUB_REF" != "refs/heads/test" ]; then
  echo "Web Test deployment is only permitted from refs/heads/test." >&2
  exit 1
fi

api="https://api.github.com/repos/${GITHUB_REPOSITORY}"
accept="Accept: application/vnd.github+json"

if ! branch_json=$(curl --fail --silent --show-error --max-time 15 -H "$accept" "${api}/branches/test"); then
  echo "The protected test branch could not be read." >&2
  exit 1
fi
if ! printf '%s' "$branch_json" | jq -e '.protected == true' >/dev/null; then
  echo "Branch test must be protected before deployment." >&2
  exit 1
fi

if ! environment_json=$(curl --fail --silent --show-error --max-time 15 -H "$accept" "${api}/environments/test"); then
  echo "The test environment is missing or unreadable; configure required reviewer and branch policy protection before deployment." >&2
  exit 1
fi
if ! printf '%s' "$environment_json" | jq -e '[.protection_rules[]? | select(.type == "required_reviewers" and ((.reviewers // []) | length > 0))] | length > 0' >/dev/null; then
  echo "The test environment requires at least one required reviewer before deployment." >&2
  exit 1
fi
if ! printf '%s' "$environment_json" | jq -e '[.protection_rules[]? | select(.type == "branch_policy")] | length > 0' >/dev/null; then
  echo "The test environment requires a deployment branch policy before deployment." >&2
  exit 1
fi
if ! printf '%s' "$environment_json" | jq -e '.deployment_branch_policy.custom_branch_policies == true and .deployment_branch_policy.protected_branches == false' >/dev/null; then
  echo "The test environment must use custom branch policies restricted to branch test." >&2
  exit 1
fi

if ! policies_json=$(curl --fail --silent --show-error --max-time 15 -H "$accept" "${api}/environments/test/deployment-branch-policies"); then
  echo "The test environment deployment branch policies could not be read." >&2
  exit 1
fi
if ! printf '%s' "$policies_json" | jq -e '.total_count == 1 and (.branch_policies | length == 1) and .branch_policies[0].type == "branch" and .branch_policies[0].name == "test"' >/dev/null; then
  echo "The test environment branch policy must allow branch test only." >&2
  exit 1
fi

echo "Protected test branch, environment required reviewer and branch policy verified."
