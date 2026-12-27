#!/usr/bin/env bash
# Prints the file name of the one Module Package in a directory, once its bytes are proven.
#
#   bash ci/received-package.sh <directory> <module id>
#
# The archive must match the checksum beside it. That only shows the pair is whole: someone who could
# change the archive could change its checksum too. So in CI, EXPECTED_PACKAGE_SHA256 must also name the
# digest the package job reported, and the archive must have it. CI without a digest is refused, because
# a job output that went missing would otherwise pass for a match. On your own computer it is optional.
set -Eeuo pipefail

directory="${1:?the directory that holds the Module Package}"
module_id="${2:?the module id}"
expected="${EXPECTED_PACKAGE_SHA256:-}"

fail() {
  echo "received-package: $*" >&2
  exit 1
}

if [[ -n "${CI:-}${GITHUB_ACTIONS:-}" || -n "$expected" ]]; then
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] ||
    fail "EXPECTED_PACKAGE_SHA256 must be the SHA-256 digest the package job reported."
fi

mapfile -t archives < <(find "$directory" -maxdepth 1 -type f -name "$module_id-*.tar.gz" -print)
[[ "${#archives[@]}" -eq 1 ]] || fail "expected exactly one Module Package. Run bash ci/package.sh first."
archive="$(basename -- "${archives[0]}")"
(cd "$directory" && sha256sum --check --strict --status "$archive.sha256") ||
  fail "$archive does not match its checksum."
digest="$(sha256sum "$directory/$archive" | cut -d' ' -f1)"
[[ -z "$expected" || "$digest" == "$expected" ]] ||
  fail "$archive is not the package the package job built."
echo "$archive"
