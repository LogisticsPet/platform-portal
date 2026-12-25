#!/usr/bin/env bash
# Starts Backstage on http://localhost:3000. Extra arguments go to `yarn start`.
# Credentials come from the file in ENV_FILE (default: app/.env, git-ignored) or the environment.
cd "$(dirname "$0")/../app" || exit 1

# The app needs Node 22 or 24.
if [[ $(node -v 2>/dev/null) != v2[24].* ]]; then
  # nvm.sh is not safe under `set -u`, so it runs before the strict mode below.
  source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use 24 || exit 1
fi

set -euo pipefail

env_file=${ENV_FILE:-$PWD/.env}
if [[ -n ${ENV_FILE:-} && ! -r $env_file ]]; then
  echo "Cannot read ENV_FILE: $env_file" >&2
  exit 1
fi
if [[ -f $env_file ]]; then
  set -a
  source "$env_file"
  set +a
fi

missing=()
for name in GITHUB_APP_ID GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET GITHUB_APP_PRIVATE_KEY_FILE; do
  [[ -n ${!name:-} ]] || missing+=("$name")
done
if ((${#missing[@]})); then
  echo "Set ${missing[*]} in $env_file (see app/.env.example)." >&2
  exit 1
fi

if [[ ! -r $GITHUB_APP_PRIVATE_KEY_FILE ]]; then
  echo "Cannot read the private key file: $GITHUB_APP_PRIVATE_KEY_FILE" >&2
  exit 1
fi
GITHUB_APP_PRIVATE_KEY=$(<"$GITHUB_APP_PRIVATE_KEY_FILE")
export GITHUB_APP_PRIVATE_KEY

# TechDocs builds pages in a container. Docker Desktop alternatives keep the socket elsewhere and
# share only the home directory with their VM.
if command -v docker >/dev/null; then
  export DOCKER_HOST=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
  export TMPDIR=$HOME/.cache/logisticspet-idp
  mkdir -p "$TMPDIR"
fi

yarn install --immutable
exec yarn start "$@"
