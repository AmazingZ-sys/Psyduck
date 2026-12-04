#!/usr/bin/env bash
set -euo pipefail

# One-click VPS backend update script for Psyduck.
# Pulls a release-tagged Hono API image from GHCR, resolves its immutable digest,
# runs full preflight/DB-compat/backup/migration/health checks via deploy-api.sh,
# and executes post-deploy smoke verification.
#
# Usage:
#   ./infrastructure/scripts/vps-update-api.sh           # auto-fetch latest formal GitHub Release
#   ./infrastructure/scripts/vps-update-api.sh v1.0.0    # deploy specific release tag

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

CONFIG_FILE="${DEPLOY_CONF:-/etc/psyduck/deploy.conf}"
VERSION_ARG=""
ALLOW_PRERELEASE="false"
SKIP_PULL="false"
ALLOW_SAME_VERSION="false"
SKIP_SMOKE="false"

usage() {
  cat <<'EOF'
Usage: vps-update-api.sh [vX.Y.Z] [options]

Arguments:
  vX.Y.Z                  Target release version tag. If omitted, queries latest
                          formal GitHub Release using GITHUB_REPO from deploy.conf.

Options:
  --config <path>         Path to deploy.conf (default: /etc/psyduck/deploy.conf)
  --allow-prerelease      Allow non-vX.Y.Z tags (for staging tests only)
  --skip-pull             Use already-present local Docker image (for local tests)
  --allow-same-version    Allow re-deploying the currently active version
  --skip-smoke            Skip post-deploy smoke-test.mjs verification
  -h, --help              Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config) CONFIG_FILE="$2"; shift 2 ;;
    --allow-prerelease) ALLOW_PRERELEASE="true"; shift ;;
    --skip-pull) SKIP_PULL="true"; shift ;;
    --allow-same-version) ALLOW_SAME_VERSION="true"; shift ;;
    --skip-smoke) SKIP_SMOKE="true"; shift ;;
    -h|--help) usage; exit 0 ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
    *)
      if [[ -z "${VERSION_ARG}" ]]; then
        VERSION_ARG="$1"
        shift
      else
        echo "Unexpected extra argument: $1" >&2
        usage
        exit 1
      fi
      ;;
  esac
done

# Load server defaults from deploy.conf if present
if [[ -f "${CONFIG_FILE}" ]]; then
  # shellcheck disable=SC1090
  source "${CONFIG_FILE}"
fi

GITHUB_REPO="${GITHUB_REPO:-}"
GHCR_IMAGE_REPO="${GHCR_IMAGE_REPO:-}"
GHCR_READ_USER="${GHCR_READ_USER:-}"
GHCR_READ_TOKEN="${GHCR_READ_TOKEN:-}"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/infrastructure/docker/compose.prod.yaml}"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-psyduck-prod}"
API_ENV_FILE="${API_ENV_FILE:-/etc/psyduck/api.env}"
API_MIGRATE_ENV_FILE="${API_MIGRATE_ENV_FILE:-${API_ENV_FILE}}"
POSTGRES_ENV_FILE="${POSTGRES_ENV_FILE:-/etc/psyduck/postgres.env}"
STATE_DIR="${STATE_DIR:-/var/lib/psyduck/releases}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/psyduck}"
API_BIND_PORT="${API_BIND_PORT:-4000}"
ENV_MODE="${ENV_MODE:-production}"
LOCAL_DB="${LOCAL_DB:-false}"
WEB_PUBLIC_URL="${WEB_PUBLIC_URL:-}"
REVALIDATE_SECRET="${REVALIDATE_SECRET:-}"

if [[ -z "${GHCR_IMAGE_REPO}" && -n "${GITHUB_REPO}" ]]; then
  GHCR_IMAGE_REPO="ghcr.io/$(printf '%s' "${GITHUB_REPO}" | tr '[:upper:]' '[:lower:]')-api"
fi

if [[ -z "${GHCR_IMAGE_REPO}" ]]; then
  echo "ERROR: Set GHCR_IMAGE_REPO (or GITHUB_REPO) in ${CONFIG_FILE} or environment." >&2
  exit 1
fi

# Resolve latest formal GitHub Release tag when no explicit version was passed
if [[ -z "${VERSION_ARG}" ]]; then
  if [[ -z "${GITHUB_REPO}" ]]; then
    echo "ERROR: Pass a version tag (e.g. v1.0.0) or set GITHUB_REPO in ${CONFIG_FILE}." >&2
    exit 1
  fi
  echo "==> Fetching latest formal GitHub Release for ${GITHUB_REPO}"
  API_HEADERS=(-H "Accept: application/vnd.github+json")
  if [[ -n "${GHCR_READ_TOKEN}" ]]; then
    API_HEADERS+=(-H "Authorization: Bearer ${GHCR_READ_TOKEN}")
  fi
  RELEASE_JSON="$(curl -fsSL "${API_HEADERS[@]}" "https://api.github.com/repos/${GITHUB_REPO}/releases/latest")"
  VERSION_ARG="$(printf '%s' "${RELEASE_JSON}" | sed -nE 's/.*"tag_name"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/p' | head -n 1)"
  if [[ -z "${VERSION_ARG}" ]]; then
    echo "ERROR: Could not resolve latest release tag from GitHub API for ${GITHUB_REPO}." >&2
    exit 1
  fi
  echo "    Resolved latest release: ${VERSION_ARG}"
fi

if [[ "${ALLOW_PRERELEASE}" != "true" && ! "${VERSION_ARG}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "ERROR: Version '${VERSION_ARG}' must strictly match vX.Y.Z (pass --allow-prerelease only for staging)." >&2
  exit 1
fi

TAGGED_IMAGE="${GHCR_IMAGE_REPO}:${VERSION_ARG}"

if [[ "${SKIP_PULL}" != "true" ]]; then
  if [[ -n "${GHCR_READ_USER}" && -n "${GHCR_READ_TOKEN}" ]]; then
    echo "==> Authenticating Docker to ghcr.io (read-only)"
    printf '%s' "${GHCR_READ_TOKEN}" | docker login ghcr.io --username "${GHCR_READ_USER}" --password-stdin >/dev/null
  fi
  echo "==> Pulling release image ${TAGGED_IMAGE}"
  docker pull "${TAGGED_IMAGE}"
else
  docker image inspect "${TAGGED_IMAGE}" >/dev/null
fi

# Pin immutable RepoDigest when pulled from GHCR; fall back to tagged image for local builds
RESOLVED_DIGEST="$(docker image inspect --format '{{index .RepoDigests 0}}' "${TAGGED_IMAGE}" 2>/dev/null || true)"
if [[ -n "${RESOLVED_DIGEST}" && "${RESOLVED_DIGEST}" == *"@sha256:"* ]]; then
  PINNED_IMAGE_REF="${RESOLVED_DIGEST}"
else
  PINNED_IMAGE_REF="${TAGGED_IMAGE}"
fi

GIT_SHA="$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "${TAGGED_IMAGE}" 2>/dev/null || true)"
GIT_SHA="${GIT_SHA:-unknown}"

echo "==> Deploying Psyduck API ${VERSION_ARG} (${PINNED_IMAGE_REF})"

DEPLOY_ARGS=(
  --version "${VERSION_ARG}"
  --image "${PINNED_IMAGE_REF}"
  --sha "${GIT_SHA}"
  --compose-file "${COMPOSE_FILE}"
  --project "${COMPOSE_PROJECT_NAME}"
  --env-file "${API_ENV_FILE}"
  --migrate-env-file "${API_MIGRATE_ENV_FILE}"
  --postgres-env-file "${POSTGRES_ENV_FILE}"
  --state-dir "${STATE_DIR}"
  --backup-dir "${BACKUP_DIR}"
  --bind-port "${API_BIND_PORT}"
  --env-mode "${ENV_MODE}"
  --skip-pull
)

if [[ "${LOCAL_DB}" == "true" ]]; then
  DEPLOY_ARGS+=(--local-db)
fi
if [[ "${ALLOW_SAME_VERSION}" == "true" ]]; then
  DEPLOY_ARGS+=(--allow-same-version)
fi

"${SCRIPT_DIR}/deploy-api.sh" "${DEPLOY_ARGS[@]}"

if [[ "${SKIP_SMOKE}" != "true" ]]; then
  echo "==> Running post-update smoke test"
  SMOKE_ARGS=(
    --api-url "http://127.0.0.1:${API_BIND_PORT}"
    --expected-version "${VERSION_ARG}"
  )
  if [[ -n "${WEB_PUBLIC_URL}" ]]; then
    SMOKE_ARGS+=(--web-url "${WEB_PUBLIC_URL}")
  fi

  if command -v node >/dev/null 2>&1; then
    node "${SCRIPT_DIR}/smoke-test.mjs" "${SMOKE_ARGS[@]}"
  else
    docker run --rm --network host --entrypoint node \
      -v "${SCRIPT_DIR}/smoke-test.mjs:/tmp/smoke-test.mjs:ro" \
      "${PINNED_IMAGE_REF}" /tmp/smoke-test.mjs "${SMOKE_ARGS[@]}"
  fi

  if [[ -n "${WEB_PUBLIC_URL}" && -n "${REVALIDATE_SECRET}" ]]; then
    echo "==> Triggering signed Web cache revalidation on ${WEB_PUBLIC_URL}"
    if command -v node >/dev/null 2>&1; then
      REVALIDATE_SECRET="${REVALIDATE_SECRET}" node "${SCRIPT_DIR}/trigger-revalidate.mjs" \
        --web-url "${WEB_PUBLIC_URL}" --event settings.updated
    else
      docker run --rm --entrypoint node \
        -e "REVALIDATE_SECRET=${REVALIDATE_SECRET}" \
        -v "${SCRIPT_DIR}/trigger-revalidate.mjs:/tmp/trigger-revalidate.mjs:ro" \
        "${PINNED_IMAGE_REF}" /tmp/trigger-revalidate.mjs \
        --web-url "${WEB_PUBLIC_URL}" --event settings.updated
    fi
  fi
fi

echo "==> One-click VPS update succeeded for ${VERSION_ARG}"
