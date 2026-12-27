#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${IMAGE_DIGEST:?IMAGE_DIGEST is required}"
: "${RAILWAY_TOKEN:?RAILWAY_TOKEN is required}"

if ! printf '%s' "$IMAGE_DIGEST" | grep -Eq '^sha256:[0-9a-f]{64}$'; then
  echo "IMAGE_DIGEST must be a full sha256:<64 hex> digest." >&2
  exit 1
fi

repository=$(printf '%s' "$GITHUB_REPOSITORY" | tr '[:upper:]' '[:lower:]')
image_ref="ghcr.io/${repository}@${IMAGE_DIGEST}"

old_json=$(railway deployment list --service web --limit 100 --json)
previous_id=$(printf '%s' "$old_json" | jq -r '.[0].id // ""')
old_ids=$(printf '%s' "$old_json" | jq -r '.[].id')

railway service source connect --image "$image_ref" --service web --json >/dev/null

deployment_id=""
for attempt in $(seq 1 60); do
  current_json=$(railway deployment list --service web --limit 100 --json)
  status=$(printf '%s' "$current_json" | jq -r --arg old "$old_ids" --arg image "$image_ref" '
    ($old | split("\n")) as $oldIds |
    [.[] | select(.id as $id | ($oldIds | index($id)) == null)
          | select(.meta.image == $image)][0].status // ""')
  if [ "$status" = "SUCCESS" ]; then
    deployment_id=$(printf '%s' "$current_json" | jq -r --arg old "$old_ids" --arg image "$image_ref" '
      ($old | split("\n")) as $oldIds |
      [.[] | select(.id as $id | ($oldIds | index($id)) == null)
            | select(.meta.image == $image)][0].id // ""')
    break
  fi
  case "$status" in
    FAILED|CRASHED|REMOVED)
      echo "Railway web deployment ended with ${status}." >&2
      exit 1
      ;;
  esac
  if [ "$attempt" -eq 60 ]; then
    echo "Timed out waiting for Railway web deployment." >&2
    exit 1
  fi
  sleep 5
done

if [ -z "$deployment_id" ]; then
  echo "Railway did not report a successful deployment for the verified digest." >&2
  exit 1
fi

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  printf 'deployment_id=%s\nprevious_deployment_id=%s\n' "$deployment_id" "$previous_id" >> "$GITHUB_OUTPUT"
fi

echo "Deployed ${image_ref} as Railway deployment ${deployment_id} (previous ${previous_id:-none})."
