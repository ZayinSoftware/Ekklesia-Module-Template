/**
 * This module's version, written once for all of its source.
 *
 * The server runtime and both UI artifacts import it, because Ekklesia verifies each of them against
 * the manifest before it registers or mounts anything. It must equal `version` in `package.json` and
 * `ekklesia.module.json`: `pnpm version:set <version>` writes all three, and
 * `tests/identity.test.ts` fails when they differ.
 */
export const MODULE_VERSION = "0.1.0";
