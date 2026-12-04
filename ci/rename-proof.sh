#!/usr/bin/env bash
# Proves the template can still become a module: copies the tracked files to a scratch directory,
# renames the copy with scripts/rename-module.mjs, and runs the whole verification there.
#
# This is the template's own check. A module made from the template deletes it together with
# scripts/rename-module.mjs and the `rename` job in .github/workflows/ci.yml.
#
#   bash ci/rename-proof.sh [module-id] [display-name]
set -Eeuo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
module_id="${1:-care-team}"
display_name="${2:-Care Team}"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT

# Tracked files only: what a fresh clone would hold, with no build output and no node_modules.
git -C "$root" ls-files -z | (cd "$root" && xargs -0 cp --parents -t "$scratch")

cd "$scratch"
node scripts/rename-module.mjs "$module_id" "$display_name"
if grep -rIn --exclude-dir=node_modules -E '(^|[^A-Za-z0-9_])example([^A-Za-z0-9_]|$)|example_' \
  src tests drizzle ekklesia.module.json; then
  echo "rename-proof: the placeholder id is still present in the files above." >&2
  exit 1
fi
pnpm install --frozen-lockfile
pnpm verify
echo "rename-proof: the template renamed to $module_id and verified."
