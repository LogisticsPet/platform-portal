#!/usr/bin/env bash
# Checks the "New platform" template against the Platform XRD of a platform-apis checkout.
# Offline. Needs the crossplane CLI and Node 24 or 26.
#
#   scripts/check-platform-api.sh [path to platform-apis, default ../platform-apis]
idp=$(cd "$(dirname "$0")/.." && pwd)
platform_apis=$(cd "${1:-$idp/../platform-apis}" && pwd) || exit 1

if [[ $(node -v 2>/dev/null) != v2[46].* ]]; then
  # nvm.sh is not safe under `set -u`, so it runs before the strict mode below.
  source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use 26 >/dev/null || exit 1
fi

set -euo pipefail
command -v crossplane >/dev/null || { echo "error: crossplane CLI not found on PATH" >&2; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

(cd "$idp/app" && CI=true PLATFORM_APIS="$platform_apis" SAMPLES_OUT="$tmp" \
  yarn test --watchAll=false platformApi)

xrd=$platform_apis/apis/platform/definition.yaml

echo "--- requests the XRD must accept"
crossplane resource validate "$xrd" "$tmp/valid" --error-on-missing-schemas

echo "--- reserved names the XRD must refuse"
for file in "$tmp"/invalid/*.yaml; do
  # A failing exit is not enough: a typo in the kind would give one too.
  out=$(crossplane resource validate "$xrd" "$file" 2>&1) && {
    echo "error: the XRD accepted $(basename "$file" .yaml)" >&2
    exit 1
  }
  grep -Eq ' 0 missing schemas, .* [1-9][0-9]* failure cases' <<<"$out" || {
    echo "$out" >&2
    exit 1
  }
  echo "refused $(basename "$file" .yaml)"
done
