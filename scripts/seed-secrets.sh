#!/usr/bin/env bash
# Creates the AWS Secrets Manager entries of one environment.
#   scripts/seed-secrets.sh [environment]        (default: pilot)
# It is safe to run again: private values that already exist are kept, and
# generated keys are never printed.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

ENV=${1:-pilot}
REGION=${AWS_REGION:-ap-south-1}
PREFIX="zippyra/${ENV}"

umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Prints the current JSON value of a secret, or {} if it has none yet. Any other
# failure (no permission, no network) stops the script, so nothing is overwritten.
read_secret() {
  if aws secretsmanager get-secret-value --secret-id "$1" --region "$REGION" \
      --query SecretString --output text 2>"$work/error"; then
    return
  fi
  if grep -q ResourceNotFoundException "$work/error"; then
    echo '{}'
    return
  fi
  cat "$work/error" >&2
  return 1
}

# Stores the JSON on stdin. It goes through a private file, because command line
# arguments are visible to other users of the machine.
write_secret() {
  cat >"$work/value"
  if aws secretsmanager describe-secret --secret-id "$1" --region "$REGION" >/dev/null 2>&1; then
    aws secretsmanager put-secret-value --secret-id "$1" --region "$REGION" \
      --secret-string "file://$work/value" >/dev/null
  else
    aws secretsmanager create-secret --name "$1" --description "$2" --region "$REGION" \
      --secret-string "file://$work/value" >/dev/null
  fi
}

# These were published in the repository, so they protect nothing.
is_private() {
  case "$1" in
    "" | zippyra-dev-jwt-secret-key-32bytes | dev-secret-key-change-in-prod | dev-jwt-secret-key-32chars-min!!) return 1 ;;
  esac
}

echo "Seeding ${PREFIX} in ${REGION}..."

shared=$(read_secret "${PREFIX}/shared")
before=$shared
if ! is_private "$(jq -r '.JWT_SECRET // ""' <<<"$shared")"; then
  shared=$(NEW=$(openssl rand -base64 48) jq '.JWT_SECRET = env.NEW' <<<"$shared")
  echo "${PREFIX}/shared: generated a private JWT_SECRET"
fi
if [ -z "$(jq -r '.ENCRYPTION_MASTER_KEY // ""' <<<"$shared")" ]; then
  shared=$(NEW=$(openssl rand -base64 32) jq '.ENCRYPTION_MASTER_KEY = env.NEW' <<<"$shared")
  echo "${PREFIX}/shared: generated a private ENCRYPTION_MASTER_KEY"
fi
shared=$(jq '.DB_MAX_CONNS //= "10"' <<<"$shared")
if [ "$(jq -S . <<<"$before")" = "$(jq -S . <<<"$shared")" ]; then
  echo "${PREFIX}/shared: kept"
else
  write_secret "${PREFIX}/shared" "Shared secrets for Zippyra" <<<"$shared"
fi

for service_dir in backend/services/*/; do
  svc=$(basename "$service_dir")
  if [ "$(read_secret "${PREFIX}/${svc}")" != '{}' ]; then
    echo "${PREFIX}/${svc}: kept"
    continue
  fi
  jq -n --arg name "$svc" '{SERVICE_NAME: $name}' | write_secret "${PREFIX}/${svc}" "Secrets for ${svc}"
  echo "${PREFIX}/${svc}: created"
done

echo "Done."
