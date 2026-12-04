#!/usr/bin/env bash
set -euo pipefail

# Controlled VPS / Staging API deployment script for Psyduck.
# Enforces host-level deploy lock, env preflight validation, version monotonicity,
# pre-deploy DB compatibility check, verified pg_dump backup, formal Drizzle migration,
# container health/version verification, and automatic rollback on failure.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

RELEASE_VERSION=""
API_IMAGE_REF=""
GIT_SHA="unknown"
COMPOSE_FILE="${REPO_ROOT}/infrastructure/docker/compose.prod.yaml"
COMPOSE_PROJECT_NAME="psyduck-prod"
API_ENV_FILE="/etc/psyduck/api.env"
API_MIGRATE_ENV_FILE=""
POSTGRES_ENV_FILE="/etc/psyduck/postgres.env"
STATE_DIR="/var/lib/psyduck/releases"
BACKUP_DIR="/var/backups/psyduck"
API_BIND_PORT="4000"
ENV_MODE="production"
SKIP_PULL="false"
LOCAL_DB="false"
ALLOW_SAME_VERSION="false"

usage() {
  cat <<'EOF'
Usage: deploy-api.sh --version <vX.Y.Z> --image <image-ref> [options]

Options:
  --version <ver>           Release version tag (e.g. v1.0.0)
  --image <ref>             Docker image ref (immutable digest in production)
  --sha <git-sha>           Git commit SHA
  --compose-file <path>     Path to compose.prod.yaml
  --project <name>          Docker Compose project name
  --env-file <path>         Path to API runtime env file
  --migrate-env-file <path> Optional separate env file for DB migration role
  --postgres-env-file <p>   Path to Postgres env file (with --local-db)
  --state-dir <dir>         Directory storing release ledger and host lock
  --backup-dir <dir>        Directory storing pre-migration pg_dump backups
  --bind-port <port>        Loopback host port mapped to container 4000
  --env-mode <mode>         production (default) or staging
  --skip-pull               Do not pull image from remote registry
  --local-db                Enable compose local-db postgres profile
  --allow-same-version      Allow re-deploying the currently active version
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version) RELEASE_VERSION="$2"; shift 2 ;;
    --image) API_IMAGE_REF="$2"; shift 2 ;;
    --sha) GIT_SHA="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --project) COMPOSE_PROJECT_NAME="$2"; shift 2 ;;
    --env-file) API_ENV_FILE="$2"; shift 2 ;;
    --migrate-env-file) API_MIGRATE_ENV_FILE="$2"; shift 2 ;;
    --postgres-env-file) POSTGRES_ENV_FILE="$2"; shift 2 ;;
    --state-dir) STATE_DIR="$2"; shift 2 ;;
    --backup-dir) BACKUP_DIR="$2"; shift 2 ;;
    --bind-port) API_BIND_PORT="$2"; shift 2 ;;
    --env-mode) ENV_MODE="$2"; shift 2 ;;
    --skip-pull) SKIP_PULL="true"; shift ;;
    --local-db) LOCAL_DB="true"; shift ;;
    --allow-same-version) ALLOW_SAME_VERSION="true"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

if [[ -z "${RELEASE_VERSION}" || -z "${API_IMAGE_REF}" ]]; then
  echo "Both --version and --image are required." >&2
  usage
  exit 1
fi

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
BACKUP_DIR="$(abs_path "${BACKUP_DIR}")"

mkdir -p "${STATE_DIR}" "${BACKUP_DIR}"

# 1. Acquire atomic host deployment lock (portable across Linux and macOS)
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

export COMPOSE_PROJECT_NAME API_IMAGE_REF API_ENV_FILE API_MIGRATE_ENV_FILE POSTGRES_ENV_FILE API_BIND_PORT

COMPOSE_ARGS=(-f "${COMPOSE_FILE}" -p "${COMPOSE_PROJECT_NAME}")
if [[ "${LOCAL_DB}" == "true" ]]; then
  COMPOSE_ARGS+=(--profile local-db)
fi

run_compose() {
  docker compose "${COMPOSE_ARGS[@]}" "$@"
}

read_env_value() {
  local file="$1"
  local key="$2"
  grep -E "^${key}=" "${file}" | tail -n 1 | cut -d'=' -f2- | sed -E 's/^["'\'']|["'\'']$//g' || true
}

sha256_file() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "${file}" | awk '{print $1}'
  else
    shasum -a 256 "${file}" | awk '{print $1}'
  fi
}

compare_semver() {
  # Returns: -1 if $1 < $2, 0 if $1 == $2, 1 if $1 > $2 (compares major.minor.patch core)
  local a="${1#v}"
  local b="${2#v}"
  a="${a%%-*}"
  b="${b%%-*}"
  local a1 a2 a3 b1 b2 b3
  IFS='.' read -r a1 a2 a3 <<< "${a}"
  IFS='.' read -r b1 b2 b3 <<< "${b}"
  a1="${a1:-0}"; a2="${a2:-0}"; a3="${a3:-0}"
  b1="${b1:-0}"; b2="${b2:-0}"; b3="${b3:-0}"
  if (( a1 != b1 )); then (( a1 < b1 )) && echo -1 || echo 1; return; fi
  if (( a2 != b2 )); then (( a2 < b2 )) && echo -1 || echo 1; return; fi
  if (( a3 != b3 )); then (( a3 < b3 )) && echo -1 || echo 1; return; fi
  echo 0
}

echo "==> [1/8] Preflight checks (disk space and release monotonicity)"
AVAIL_KB="$(df -Pk "${BACKUP_DIR}" | awk 'NR==2 {print $4}')"
if [[ -n "${AVAIL_KB}" && "${AVAIL_KB}" -lt 262144 ]]; then
  echo "ERROR: Insufficient free disk space in ${BACKUP_DIR} (< 256 MiB available)." >&2
  exit 1
fi

if [[ ! -f "${API_ENV_FILE}" ]]; then
  echo "ERROR: Runtime env file not found: ${API_ENV_FILE}" >&2
  exit 1
fi

PREV_VERSION=""
PREV_IMAGE=""
CURRENT_FILE="${STATE_DIR}/current.env"
if [[ -f "${CURRENT_FILE}" ]]; then
  PREV_VERSION="$(read_env_value "${CURRENT_FILE}" "RELEASE_VERSION")"
  PREV_IMAGE="$(read_env_value "${CURRENT_FILE}" "API_IMAGE_REF")"
  if [[ -n "${PREV_VERSION}" ]]; then
    CMP="$(compare_semver "${RELEASE_VERSION}" "${PREV_VERSION}")"
    if [[ "${CMP}" == "-1" ]]; then
      echo "ERROR: Refusing unexpected downgrade from ${PREV_VERSION} to ${RELEASE_VERSION}. Use rollback-api.sh for rollbacks." >&2
      exit 1
    fi
    if [[ "${CMP}" == "0" && "${RELEASE_VERSION}" == "${PREV_VERSION}" && "${ALLOW_SAME_VERSION}" != "true" ]]; then
      echo "ERROR: Release ${RELEASE_VERSION} is already active. Pass --allow-same-version to re-run intentionally." >&2
      exit 1
    fi
  fi
fi

echo "==> [2/8] Preparing candidate image and validating runtime environment: ${API_IMAGE_REF}"
if [[ "${SKIP_PULL}" != "true" ]]; then
  docker pull "${API_IMAGE_REF}"
else
  docker image inspect "${API_IMAGE_REF}" >/dev/null
fi

if command -v node >/dev/null 2>&1; then
  node "${SCRIPT_DIR}/validate-prod-env.mjs" --env-file "${API_ENV_FILE}" --mode "${ENV_MODE}"
else
  docker run --rm --entrypoint node \
    -v "${SCRIPT_DIR}/validate-prod-env.mjs:/tmp/validate-prod-env.mjs:ro" \
    -v "${API_ENV_FILE}:/tmp/api.env:ro" \
    "${API_IMAGE_REF}" /tmp/validate-prod-env.mjs --env-file /tmp/api.env --mode "${ENV_MODE}"
fi

if [[ "${LOCAL_DB}" == "true" ]]; then
  echo "==> [3/8] Ensuring internal local-db PostgreSQL 18.7 is healthy"
  run_compose up -d --wait --wait-timeout 60 postgres
else
  echo "==> [3/8] Using external PostgreSQL configured in ${API_MIGRATE_ENV_FILE}"
fi

echo "==> [4/8] Running pre-deploy database compatibility check"
run_compose run --rm check-compat

echo "==> [5/8] Creating and verifying pre-migration pg_dump backup"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/psyduck-${RELEASE_VERSION}-${TIMESTAMP}.dump"
MIGRATE_DB_URL="$(read_env_value "${API_MIGRATE_ENV_FILE}" "DATABASE_URL")"
if [[ -z "${MIGRATE_DB_URL}" ]]; then
  echo "ERROR: DATABASE_URL missing in ${API_MIGRATE_ENV_FILE}" >&2
  exit 1
fi

DOCKER_NETWORK="${COMPOSE_PROJECT_NAME}_internal"
NET_ARGS=()
if docker network inspect "${DOCKER_NETWORK}" >/dev/null 2>&1; then
  NET_ARGS=(--network "${DOCKER_NETWORK}")
fi

docker run --rm "${NET_ARGS[@]}" \
  -e "PG_BACKUP_URL=${MIGRATE_DB_URL}" \
  -v "${BACKUP_DIR}:/backups" \
  postgres:18.7-bookworm \
  sh -c "pg_dump --format=custom --no-owner --no-privileges --file=/backups/$(basename "${BACKUP_FILE}") \"\$PG_BACKUP_URL\" && pg_restore --list /backups/$(basename "${BACKUP_FILE}") >/dev/null"

BACKUP_SHA256="$(sha256_file "${BACKUP_FILE}")"
printf "%s  %s\n" "${BACKUP_SHA256}" "$(basename "${BACKUP_FILE}")" > "${BACKUP_FILE}.sha256"
echo "    Verified backup: ${BACKUP_FILE} (sha256=${BACKUP_SHA256})"

echo "==> [6/8] Running formal Drizzle SQL migrations"
run_compose run --rm migrate

verify_live_api() {
  local expected_ver="$1"
  local url="http://127.0.0.1:${API_BIND_PORT}"
  local attempt=1
  while [[ "${attempt}" -le 30 ]]; do
    local headers_file
    headers_file="$(mktemp)"
    local ready_body=""
    if ready_body="$(curl -fsS -D "${headers_file}" "${url}/readyz" 2>/dev/null)"; then
      local live_ver
      live_ver="$(grep -i '^x-service-version:' "${headers_file}" | tail -n 1 | awk '{print $2}' | tr -d '\r')"
      rm -f "${headers_file}"
      if echo "${ready_body}" | grep -q '"database":"connected"' && [[ "${live_ver}" == "${expected_ver}" ]]; then
        echo "    Live API ready: version=${live_ver}, readyz=${ready_body}"
        return 0
      fi
    else
      rm -f "${headers_file}"
    fi
    sleep 1
    attempt=$((attempt + 1))
  done
  return 1
}

echo "==> [7/8] Switching API container to ${API_IMAGE_REF}"
if ! run_compose up -d --no-deps --wait --wait-timeout 60 api || ! verify_live_api "${RELEASE_VERSION}"; then
  echo "ERROR: Candidate API ${RELEASE_VERSION} failed readiness or version verification!" >&2
  if [[ -n "${PREV_IMAGE}" && -n "${PREV_VERSION}" ]]; then
    echo "==> Attempting automatic rollback to previous accepted release ${PREV_VERSION} (${PREV_IMAGE})" >&2
    export API_IMAGE_REF="${PREV_IMAGE}"
    if run_compose up -d --no-deps --wait --wait-timeout 60 api && verify_live_api "${PREV_VERSION}"; then
      echo "==> Automatic rollback to ${PREV_VERSION} succeeded." >&2
    else
      echo "CRITICAL: Automatic rollback to ${PREV_VERSION} also failed! Manual intervention required." >&2
    fi
  fi
  exit 1
fi

echo "==> [8/8] Recording accepted release ledger"
DEPLOYED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
cat > "${CURRENT_FILE}" <<EOF
RELEASE_VERSION=${RELEASE_VERSION}
API_IMAGE_REF=${API_IMAGE_REF}
GIT_SHA=${GIT_SHA}
BACKUP_FILE=${BACKUP_FILE}
BACKUP_SHA256=${BACKUP_SHA256}
DEPLOYED_AT=${DEPLOYED_AT}
EOF

printf '{"type":"deploy","version":"%s","image":"%s","sha":"%s","backupFile":"%s","backupSha256":"%s","deployedAt":"%s"}\n' \
  "${RELEASE_VERSION}" "${API_IMAGE_REF}" "${GIT_SHA}" "${BACKUP_FILE}" "${BACKUP_SHA256}" "${DEPLOYED_AT}" \
  >> "${STATE_DIR}/releases.jsonl"

echo "==> Deployment complete: Psyduck API ${RELEASE_VERSION} is live on 127.0.0.1:${API_BIND_PORT}"
