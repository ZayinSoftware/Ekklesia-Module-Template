#!/usr/bin/env bash
# Builds this module's one canonical Module Package pair (ADR 0049 in Ekklesia): the archive and its
# .sha256. The module id comes from ekklesia.module.json, so nothing here is renamed when the module
# is.
#
#   bash ci/package.sh [output-directory]      (default: build/module-package)
#
# The target is `any`: a module with no native addon runs wherever Ekklesia does. A module that adds
# one (an image library, for example) must name the platform it was built for instead, and the
# packager refuses the wrong choice either way:
#
#   MODULE_PACK_TARGET=linux-x64-glibc bash ci/package.sh
set -Eeuo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
release="${1:-$root/build/module-package}"
module_id="$(node -e 'process.stdout.write(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).id)' "$root/ekklesia.module.json")"
[[ "$module_id" =~ ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ ]] || {
  echo "package: ekklesia.module.json has no usable module id." >&2
  exit 1
}
# A release packages the commit it tags, which may not be the commit a workflow run started from
# (GITHUB_SHA), so a caller can name the revision explicitly.
target="${MODULE_PACK_TARGET:-any}"
[[ "$target" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || {
  echo "package: MODULE_PACK_TARGET is not a target name." >&2
  exit 1
}
source_revision="${MODULE_SOURCE_REVISION:-${GITHUB_SHA:-$(git -C "$root" rev-parse HEAD 2>/dev/null || true)}}"
[[ "$source_revision" =~ ^[0-9a-f]{40}$ ]] || {
  echo "package: no full source revision is available. Commit first, or set MODULE_SOURCE_REVISION." >&2
  exit 1
}

rm -rf -- "$release"
mkdir -p -- "$release"
pnpm --dir "$root" build
pnpm --dir "$root" exec ekklesia-pack-module --module "$root" --target "$target" \
  --out "$release" --license-file "$root/LICENSE" --source-revision "$source_revision"

mapfile -t archives < <(find "$release" -maxdepth 1 -type f -name "$module_id-*-$target.tar.gz" -print)
[[ "${#archives[@]}" -eq 1 ]] || {
  echo "package: expected exactly one Module Package archive." >&2
  exit 1
}
archive="${archives[0]}"
checksum="$archive.sha256"
[[ -f "$checksum" ]] || {
  echo "package: missing $(basename "$checksum")." >&2
  exit 1
}
(cd "$release" && sha256sum --check --strict "$(basename "$checksum")")
digest="$(sha256sum "$archive" | cut -d' ' -f1)"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "sha256=$digest" >>"$GITHUB_OUTPUT"
fi
echo "package: canonical pair is $(basename "$archive") and $(basename "$checksum")."
