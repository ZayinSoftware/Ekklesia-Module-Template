#!/usr/bin/env bash
# Installs this module's real Module Package into a real Ekklesia and uses it there.
#
#   bash ci/package.sh
#   bash ci/fetch-platform.sh
#   bash ci/integration.sh          (needs Docker; takes about 15 minutes)
#
# The work is done by the pinned Ekklesia release's own deployment test, scripts/smoke-deploy.sh. It
# builds the platform image, which holds no module, and starts it with a disposable PostgreSQL and
# object store. It verifies and installs the package, applies the module's migrations, and opens the
# module's pages, Settings, and display in a real browser. Then it restarts the server, recreates its
# containers, disables, enables, removes, and reinstalls the module, and checks that the module's data
# is still there. It removes everything it started.
set -Eeuo pipefail

# One GET route of this module that answers 200 to the installation's owner while the module has no
# data yet, below /api/v1/modules/<id>/. Change it with the module's routes.
probe_route="records"

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
platform="$root/build/platform"
release="${1:-$root/build/module-package}"

fail() {
  echo "integration: $*" >&2
  exit 1
}

[[ -f "$platform/scripts/smoke-deploy.sh" ]] || fail "run bash ci/fetch-platform.sh first."
release="$(cd -- "$release" 2>/dev/null && pwd)" || fail "run bash ci/package.sh first."
module_id="$(node -e 'process.stdout.write(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).id)' "$root/ekklesia.module.json")"

mapfile -t archives < <(find "$release" -maxdepth 1 -type f -name "$module_id-*.tar.gz" -print)
[[ "${#archives[@]}" -eq 1 ]] || fail "expected exactly one Module Package. Run bash ci/package.sh first."
archive="$(basename -- "${archives[0]}")"
(cd "$release" && sha256sum --check --strict "$archive.sha256") || fail "the package does not match its checksum."
# CI names the digest the package job reported, so these are the exact bytes that job built.
digest="$(sha256sum "$release/$archive" | cut -d' ' -f1)"
[[ -z "${EXPECTED_PACKAGE_SHA256:-}" || "$digest" == "$EXPECTED_PACKAGE_SHA256" ]] ||
  fail "$archive is not the package the package job built."

version="$(sed -n 's/^EKKLESIA_PLATFORM_TAG=v//p' "$root/ci/platform.env")"
echo "integration: installing $archive into Ekklesia $version"

cd "$platform"
EKKLESIA_SMOKE_PLATFORM_VERSION="$version" \
  EKKLESIA_SMOKE_TOPOLOGY=split \
  EKKLESIA_SMOKE_MODULE_RELEASE_DIR="$release" \
  EKKLESIA_SMOKE_MODULE_ID="$module_id" \
  EKKLESIA_SMOKE_MODULE_PROBE_PATH="/api/v1/modules/$module_id/$probe_route" \
  bash scripts/smoke-deploy.sh
