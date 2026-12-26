/**
 * This module's version, written once for all of its source.
 *
 * The server runtime and both UI artifacts import it, because Ekklesia verifies each of them against
 * the manifest before it registers or mounts anything. It must equal `version` in `package.json` and
 * `ekklesia.module.json`, and `tests/identity.test.ts` fails when they differ. On `main` all three state
 * `0.0.0-development`: only the release workflow writes a released version, into its release commit.
 */
export const MODULE_VERSION = "0.0.0-development";
