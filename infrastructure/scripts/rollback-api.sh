#!/usr/bin/env bash
set -euo pipefail

# Controlled VPS / Staging API rollback script for Psyduck.
# Shares the same host deployment lock as deploy-api.sh, selects either the previous
# accepted release or an explicitly requested version from releases.jsonl, verifies
# DB compatibility (--allow-ahead), restores the image digest, and confirms /readyz.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

TARGET_VERSION=""
COMPOSE_FILE="${REPO_ROOT}/infrastructure/docker/compose.prod.yaml"
COMPOSE_PROJECT_NAME="psyduck-prod"
API_ENV_FILE="/etc/psyduck/api.env"
API_MIGRATE_ENV_FILE=""
POSTGRES_ENV_FILE="/etc/psyduck/postgres.env"
STATE_DIR="/var/lib/psyduck/releases"
API_BIND_PORT="4000"
SKIP_PULL="false"
LOCAL_DB="false"

usage() {
  cat <<'EOF'
Usage: rollback-api.sh [options]

Options:
  --target-version <vX.Y.Z> Specific previous release version (defaults to immediate previous release)
  --compose-file <path>     Path to compose.prod.yaml
  --project <name>          Docker Compose project name
  --env-file <path>         Path to API runtime env file
  --migrate-env-file <path> Optional separate env file for DB compatibility check
  --postgres-env-file <p>   Path to Postgres env file (with --local-db)
  --state-dir <dir>         Directory storing release ledger and host lock
  --bind-port <port>        Loopback host port mapped to container 4000
  --skip-pull               Do not pull image from remote registry
  --local-db                Enable compose local-db postgres profile
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-version) TARGET_VERSION="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --project) COMPOSE_PROJECT_NAME="$2"; shift 2 ;;
    --env-file) API_ENV_FILE="$2"; shift 2 ;;
    --migrate-env-file) API_MIGRATE_ENV_FILE="$2"; shift 2 ;;
    --postgres-env-file) POSTGRES_ENV_FILE="$2"; shift 2 ;;
    --state-dir) STATE_DIR="$2"; shift 2 ;;
    --bind-port) API_BIND_PORT="$2"; shift 2 ;;
    --skip-pull) SKIP_PULL="true"; shift ;;
    --local-db) LOCAL_DB="true"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

if [[ -z "${API_MIGRATE_ENV_FILE}" ]]; then
  API_MIGRATE_ENV_FILE="${API_ENV_FILE}"
fi

abs_path() {
  local target="$1"
  if [[ "${target}" == /* ]]; then
    printf '%s\n' "${target}"
  else
    printf '%s/%s\n' "$(pwd)" "${target}"
  fi
}

COMPOSE_FILE="$(abs_path "${COMPOSE_FILE}")"
API_ENV_FILE="$(abs_path "${API_ENV_FILE}")"
API_MIGRATE_ENV_FILE="$(abs_path "${API_MIGRATE_ENV_FILE}")"
POSTGRES_ENV_FILE="$(abs_path "${POSTGRES_ENV_FILE}")"
STATE_DIR="$(abs_path "${STATE_DIR}")"

HISTORY_FILE="${STATE_DIR}/releases.jsonl"
CURRENT_FILE="${STATE_DIR}/current.env"
if [[ ! -f "${HISTORY_FILE}" ]]; then
  echo "ERROR: Release history ledger not found: ${HISTORY_FILE}" >&2
  exit 1
fi

# Acquire shared host deployment lock
LOCK_DIR="${STATE_DIR}/.deploy.lock"
if ! mkdir "${LOCK_DIR}" 2>/dev/null; then
  echo "ERROR: Another deployment or rollback holds lock ${LOCK_DIR}." >&2
  exit 1
fi
echo "$$" > "${LOCK_DIR}/pid"
cleanup_lock() {
  rm -rf "${LOCK_DIR}"
}
trap cleanup_lock EXIT

read_env_value() {
  local file="$1"
  local key="$2"
  grep -E "^${key}=" "${file}" | tail -n 1 | cut -d'=' -f2- | sed -E 's/^["'\'']|["'\'']$//g' || true
}

CURRENT_VERSION=""
if [[ -f "${CURRENT_FILE}" ]]; then
  CURRENT_VERSION="$(read_env_value "${CURRENT_FILE}" "RELEASE_VERSION")"
fi

select_rollback_entry() {
  # Parse releases.jsonl in reverse order without requiring jq on the host
  local line ver img sha
  local reversed
  if command -v tac >/dev/null 2>&1; then
    reversed="$(tac "${HISTORY_FILE}")"
  else
    reversed="$(tail -r "${HISTORY_FILE}")"
  fi

  while IFS= read -r line; do
    [[ -z "${line}" ]] && continue
    ver="$(printf '%s' "${line}" | sed -nE 's/.*"version":"([^"]+)".*/\1/p')"
    img="$(printf '%s' "${line}" | sed -nE 's/.*"image":"([^"]+)".*/\1/p')"
    sha="$(printf '%s' "${line}" | sed -nE 's/.*"sha":"([^"]+)".*/\1/p')"
    [[ -z "${ver}" || -z "${img}" ]] && continue

    if [[ -n "${TARGET_VERSION}" ]]; then
      if [[ "${ver}" == "${TARGET_VERSION}" ]]; then
        printf '%s\t%s\t%s\n' "${ver}" "${img}" "${sha}"
        return 0
      fi
    else
      if [[ "${ver}" != "${CURRENT_VERSION}" ]]; then
        printf '%s\t%s\t%s\n' "${ver}" "${img}" "${sha}"
        return 0
      fi
    fi
  done <<< "${reversed}"

  return 1
}

SELECTED="$(select_rollback_entry || true)"
if [[ -z "${SELECTED}" ]]; then
  echo "ERROR: Could not find a matching previous release to roll back to in ${HISTORY_FILE}." >&2
  exit 1
fi

IFS=$'\t' read -r ROLLBACK_VERSION ROLLBACK_IMAGE ROLLBACK_SHA <<< "${SELECTED}"
echo "==> [1/4] Rolling back from ${CURRENT_VERSION:-none} to ${ROLLBACK_VERSION} (${ROLLBACK_IMAGE})"

export COMPOSE_PROJECT_NAME API_ENV_FILE API_MIGRATE_ENV_FILE POSTGRES_ENV_FILE API_BIND_PORT
export API_IMAGE_REF="${ROLLBACK_IMAGE}"

COMPOSE_ARGS=(-f "${COMPOSE_FILE}" -p "${COMPOSE_PROJECT_NAME}")
if [[ "${LOCAL_DB}" == "true" ]]; then
  COMPOSE_ARGS+=(--profile local-db)
fi

run_compose() {
  docker compose "${COMPOSE_ARGS[@]}" "$@"
}

if [[ "${SKIP_PULL}" != "true" ]]; then
  docker pull "${ROLLBACK_IMAGE}"
else
  docker image inspect "${ROLLBACK_IMAGE}" >/dev/null
fi

echo "==> [2/4] Verifying database compatibility for rollback target ${ROLLBACK_VERSION}"
run_compose run --rm check-compat node /workspace/packages/database/dist/check-compat.js --allow-ahead

echo "==> [3/4] Restoring API container to ${ROLLBACK_IMAGE}"
run_compose up -d --no-deps --wait --wait-timeout 60 api

echo "==> [4/4] Verifying /readyz and X-Service-Version == ${ROLLBACK_VERSION}"
URL="http://127.0.0.1:${API_BIND_PORT}"
VERIFIED="false"
for _ in $(seq 1 30); do
  HEADERS_FILE="$(mktemp)"
  if READY_BODY="$(curl -fsS -D "${HEADERS_FILE}" "${URL}/readyz" 2>/dev/null)"; then
    LIVE_VER="$(grep -i '^x-service-version:' "${HEADERS_FILE}" | tail -n 1 | awk '{print $2}' | tr -d '\r')"
    rm -f "${HEADERS_FILE}"
    if echo "${READY_BODY}" | grep -q '"database":"connected"' && [[ "${LIVE_VER}" == "${ROLLBACK_VERSION}" ]]; then
      echo "    Rollback verified: version=${LIVE_VER}, readyz=${READY_BODY}"
      VERIFIED="true"
      break
    fi
  else
    rm -f "${HEADERS_FILE}"
  fi
  sleep 1
done

if [[ "${VERIFIED}" != "true" ]]; then
  echo "ERROR: Rolled back container did not pass readiness/version check!" >&2
  exit 1
fi

ROLLED_BACK_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
cat > "${CURRENT_FILE}" <<EOF
RELEASE_VERSION=${ROLLBACK_VERSION}
API_IMAGE_REF=${ROLLBACK_IMAGE}
GIT_SHA=${ROLLBACK_SHA}
DEPLOYED_AT=${ROLLED_BACK_AT}
EOF

printf '{"type":"rollback","fromVersion":"%s","version":"%s","image":"%s","sha":"%s","deployedAt":"%s"}\n' \
  "${CURRENT_VERSION}" "${ROLLBACK_VERSION}" "${ROLLBACK_IMAGE}" "${ROLLBACK_SHA}" "${ROLLED_BACK_AT}" \
  >> "${HISTORY_FILE}"

echo "==> Rollback complete: Psyduck API ${ROLLBACK_VERSION} is active on 127.0.0.1:${API_BIND_PORT}"
