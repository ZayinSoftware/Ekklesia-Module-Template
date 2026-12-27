#!/usr/bin/env bash
# Fetches the Ekklesia release pinned in ci/platform.env into build/platform. ci/integration.sh runs
# that release's own deployment test and builds its image from it. It is never a dependency of this
# module.
#
#   bash ci/fetch-platform.sh
set -Eeuo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
pin_file="$root/ci/platform.env"
out="$root/build/platform"

fail() {
  echo "fetch-platform: $*" >&2
  exit 1
}

pin() {
  local value
  value="$(sed -n "s/^$1=//p" "$pin_file")"
  [[ -n "$value" ]] || fail "ci/platform.env has no $1."
  printf '%s' "$value"
}

repository="$(pin EKKLESIA_PLATFORM_REPOSITORY)"
tag="$(pin EKKLESIA_PLATFORM_TAG)"
commit="$(pin EKKLESIA_PLATFORM_COMMIT)"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "EKKLESIA_PLATFORM_TAG must be a release tag, such as v0.2.12."
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "EKKLESIA_PLATFORM_COMMIT must be a full commit SHA."

rm -rf -- "$out"
mkdir -p -- "$out"
git -C "$out" init --quiet
git -C "$out" fetch --quiet --no-tags --depth=1 "$repository" "+refs/tags/${tag}:refs/remotes/pinned" ||
  fail "cannot fetch ${tag}."
# A release's tag never moves. If this one no longer names the pinned commit, stop.
[[ "$(git -C "$out" rev-parse "refs/remotes/pinned^{commit}")" == "$commit" ]] ||
  fail "${tag} is not EKKLESIA_PLATFORM_COMMIT."
git -C "$out" -c advice.detachedHead=false checkout --quiet --detach "$commit"
rm -rf -- "$out/.git"
echo "fetch-platform: Ekklesia ${tag} (${commit})"
