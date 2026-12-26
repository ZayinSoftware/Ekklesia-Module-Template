import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * `ci/received-package.sh`: the integration job uses only the exact bytes the package job built. Each
 * refusal here is one that would otherwise look like a pass.
 */

const script = fileURLToPath(new URL("../ci/received-package.sh", import.meta.url));
const ARCHIVE = "care-team-1.2.3-any.tar.gz";
const sha256 = (bytes: string) => createHash("sha256").update(bytes).digest("hex");

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "received-package-"));
});

afterEach(() => rm(directory, { force: true, recursive: true }));

async function store(name: string, bytes: string, checksumOf = bytes): Promise<void> {
  await writeFile(path.join(directory, name), bytes);
  await writeFile(path.join(directory, `${name}.sha256`), `${sha256(checksumOf)}  ${name}\n`);
}

function receive(environment: Readonly<Record<string, string>>) {
  // This environment and no more: these tests run in CI too, where CI is set.
  const { status, stderr, stdout } = spawnSync("bash", [script, directory, "care-team"], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", ...environment },
  });
  return { status, stderr: stderr.trim(), stdout: stdout.trim() };
}

const NEEDS_DIGEST =
  "received-package: EXPECTED_PACKAGE_SHA256 must be the SHA-256 digest the package job reported.";

describe("the package the integration job receives", () => {
  it("is used when it has the digest the package job reported", async () => {
    await store(ARCHIVE, "built");
    for (const ci of [{ CI: "true" }, { GITHUB_ACTIONS: "true" }, {}]) {
      expect(receive({ ...ci, EXPECTED_PACKAGE_SHA256: sha256("built") })).toEqual({
        status: 0,
        stderr: "",
        stdout: ARCHIVE,
      });
    }
  });

  it("is refused in CI when the digest is missing, though its own checksum matches", async () => {
    await store(ARCHIVE, "built");
    for (const environment of [
      { CI: "true" },
      { GITHUB_ACTIONS: "true" },
      { CI: "true", EXPECTED_PACKAGE_SHA256: "" },
    ]) {
      expect(receive(environment)).toEqual({ status: 1, stderr: NEEDS_DIGEST, stdout: "" });
    }
  });

  it("is refused when the digest isn't one", async () => {
    await store(ARCHIVE, "built");
    for (const digest of ["sha256", sha256("built").slice(1), `${sha256("built")} `, "*"]) {
      for (const ci of [{ CI: "true" }, {}]) {
        expect(receive({ ...ci, EXPECTED_PACKAGE_SHA256: digest })).toEqual({
          status: 1,
          stderr: NEEDS_DIGEST,
          stdout: "",
        });
      }
    }
  });

  it("is refused when it is another package, changed together with its checksum", async () => {
    await store(ARCHIVE, "changed");
    for (const ci of [{ CI: "true" }, {}]) {
      expect(receive({ ...ci, EXPECTED_PACKAGE_SHA256: sha256("built") })).toEqual({
        status: 1,
        stderr: `received-package: ${ARCHIVE} is not the package the package job built.`,
        stdout: "",
      });
    }
  });

  it("needs no digest outside CI, but must still match its own checksum", async () => {
    await store(ARCHIVE, "built");
    expect(receive({})).toEqual({ status: 0, stderr: "", stdout: ARCHIVE });
    await store(ARCHIVE, "changed", "built");
    const refused = receive({});
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(`${ARCHIVE} does not match its checksum.`);
  });

  it("is refused when there is none, or more than one", async () => {
    const problem = "received-package: expected exactly one Module Package.";
    expect(receive({}).stderr).toContain(problem);
    await store(ARCHIVE, "built");
    await store("care-team-1.2.4-any.tar.gz", "built");
    expect(receive({}).stderr).toContain(problem);
  });
});
