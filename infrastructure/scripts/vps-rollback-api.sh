#!/usr/bin/env bash
set -euo pipefail

# One-click VPS backend rollback script for Psyduck.
# Reads server defaults from /etc/psyduck/deploy.conf and rolls back to either
# the immediate previous accepted release or a specified vX.Y.Z release.
#
# Usage:
#   ./infrastructure/scripts/vps-rollback-api.sh           # roll back to previous accepted release
#   ./infrastructure/scripts/vps-rollback-api.sh v1.0.0    # roll back to specific release

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

CONFIG_FILE="${DEPLOY_CONF:-/etc/psyduck/deploy.conf}"
TARGET_VERSION=""
SKIP_PULL="false"
SKIP_SMOKE="false"

usage() {
  cat <<'EOF'
Usage: vps-rollback-api.sh [vX.Y.Z] [options]

Arguments:
  vX.Y.Z             Optional target release version. Defaults to immediate previous release.

Options:
  --config <path>    Path to deploy.conf (default: /etc/psyduck/deploy.conf)
  --skip-pull        Use already-present local Docker image (for local tests)
  --skip-smoke       Skip post-rollback smoke-test.mjs verification
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config) CONFIG_FILE="$2"; shift 2 ;;
    --skip-pull) SKIP_PULL="true"; shift ;;
    --skip-smoke) SKIP_SMOKE="true"; shift ;;
    -h|--help) usage; exit 0 ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
    *)
      if [[ -z "${TARGET_VERSION}" ]]; then
        TARGET_VERSION="$1"
        shift
      else
        echo "Unexpected extra argument: $1" >&2
        usage
        exit 1
      fi
      ;;
  esac
done

if [[ -f "${CONFIG_FILE}" ]]; then
  # shellcheck disable=SC1090
  source "${CONFIG_FILE}"
fi

GHCR_READ_USER="${GHCR_READ_USER:-}"
GHCR_READ_TOKEN="${GHCR_READ_TOKEN:-}"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/infrastructure/docker/compose.prod.yaml}"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-psyduck-prod}"
API_ENV_FILE="${API_ENV_FILE:-/etc/psyduck/api.env}"
API_MIGRATE_ENV_FILE="${API_MIGRATE_ENV_FILE:-${API_ENV_FILE}}"
POSTGRES_ENV_FILE="${POSTGRES_ENV_FILE:-/etc/psyduck/postgres.env}"
STATE_DIR="${STATE_DIR:-/var/lib/psyduck/releases}"
API_BIND_PORT="${API_BIND_PORT:-4000}"
LOCAL_DB="${LOCAL_DB:-false}"

if [[ "${SKIP_PULL}" != "true" && -n "${GHCR_READ_USER}" && -n "${GHCR_READ_TOKEN}" ]]; then
  printf '%s' "${GHCR_READ_TOKEN}" | docker login ghcr.io --username "${GHCR_READ_USER}" --password-stdin >/dev/null
fi

ROLLBACK_ARGS=(
  --compose-file "${COMPOSE_FILE}"
  --project "${COMPOSE_PROJECT_NAME}"
  --env-file "${API_ENV_FILE}"
  --migrate-env-file "${API_MIGRATE_ENV_FILE}"
  --postgres-env-file "${POSTGRES_ENV_FILE}"
  --state-dir "${STATE_DIR}"
  --bind-port "${API_BIND_PORT}"
)

if [[ -n "${TARGET_VERSION}" ]]; then
  ROLLBACK_ARGS+=(--target-version "${TARGET_VERSION}")
fi
if [[ "${SKIP_PULL}" == "true" ]]; then
  ROLLBACK_ARGS+=(--skip-pull)
fi
if [[ "${LOCAL_DB}" == "true" ]]; then
  ROLLBACK_ARGS+=(--local-db)
fi

"${SCRIPT_DIR}/rollback-api.sh" "${ROLLBACK_ARGS[@]}"

if [[ "${SKIP_SMOKE}" != "true" ]]; then
  ACTIVE_VERSION="$(grep -E '^RELEASE_VERSION=' "${STATE_DIR}/current.env" | tail -n 1 | cut -d'=' -f2-)"
  ACTIVE_IMAGE="$(grep -E '^API_IMAGE_REF=' "${STATE_DIR}/current.env" | tail -n 1 | cut -d'=' -f2-)"
  echo "==> Running post-rollback smoke test (expected version: ${ACTIVE_VERSION})"
  if command -v node >/dev/null 2>&1; then
    node "${SCRIPT_DIR}/smoke-test.mjs" \
      --api-url "http://127.0.0.1:${API_BIND_PORT}" \
      --expected-version "${ACTIVE_VERSION}"
  else
    docker run --rm --network host --entrypoint node \
      -v "${SCRIPT_DIR}/smoke-test.mjs:/tmp/smoke-test.mjs:ro" \
      "${ACTIVE_IMAGE}" /tmp/smoke-test.mjs \
      --api-url "http://127.0.0.1:${API_BIND_PORT}" \
      --expected-version "${ACTIVE_VERSION}"
  fi
fi

echo "==> One-click VPS rollback succeeded"
