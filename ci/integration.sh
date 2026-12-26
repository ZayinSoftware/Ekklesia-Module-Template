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
# containers, disables, enables, removes, and reinstalls the module, and checks that the module answers
# and its migration history is kept. It removes everything it started.
#
# IT DOES NOT CHECK YOUR MODULE'S DATA. That test writes a row and reads it back at every step only for
# the template's own `example_records` table, under the id `example`. For any other module it asks
# `probe_route` for a 200, and an empty list answers 200 too. Before you say that your module's data
# survives a restart or a reinstallation, add a check that writes through your own API and reads it back.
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

archive="$(bash "$root/ci/received-package.sh" "$release" "$module_id")" || exit 1

version="$(sed -n 's/^EKKLESIA_PLATFORM_TAG=v//p' "$root/ci/platform.env")"
echo "integration: installing $archive into Ekklesia $version"

cd "$platform"
EKKLESIA_SMOKE_PLATFORM_VERSION="$version" \
  EKKLESIA_SMOKE_TOPOLOGY=split \
  EKKLESIA_SMOKE_MODULE_RELEASE_DIR="$release" \
  EKKLESIA_SMOKE_MODULE_ID="$module_id" \
  EKKLESIA_SMOKE_MODULE_PROBE_PATH="/api/v1/modules/$module_id/$probe_route" \
  bash scripts/smoke-deploy.sh

# The id is spelled out, not read from the manifest: it is the one Ekklesia's test knows a table for.
if [[ "$module_id" == example ]]; then
  echo "integration: $module_id installs, runs, and keeps its data in Ekklesia $version."
else
  echo "integration: $module_id installs and runs in Ekklesia $version. Its data was not checked."
fi
