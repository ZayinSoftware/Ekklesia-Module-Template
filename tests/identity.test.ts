import { readFile } from "node:fs/promises";
import { moduleTablePrefix } from "@ekklesia/module-database";
import { parseModuleManifest, parseModuleMigrationPolicy } from "@ekklesia/module-sdk";
import { describe, expect, it } from "vitest";
import moduleSchema from "../src/schema/index.js";
import moduleRuntime from "../src/server/index.js";
import { MODULE_VERSION } from "../src/version.js";

/**
 * One module, one identity.
 *
 * A module's id and version are written in several files, and Ekklesia refuses a package in which
 * they disagree, at install time, on someone else's server. This test says so here instead. It reads
 * every value from the files themselves and hardcodes none, so it keeps working after the module is
 * renamed (`scripts/rename-module.mjs`) and keeps guarding each later edit.
 */

async function readJson(relative: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(`../${relative}`, import.meta.url), "utf8")) as unknown;
}

async function readText(relative: string): Promise<string> {
  return readFile(new URL(`../${relative}`, import.meta.url), "utf8");
}

interface PackageJson {
  readonly name?: string;
  readonly version?: string;
  readonly type?: string;
  readonly packageManager?: string;
  readonly ekklesia?: { readonly layer?: string };
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

describe("module identity", () => {
  it("states one version in package.json, the manifest, and the source", async () => {
    const packageJson = (await readJson("package.json")) as PackageJson;
    const manifest = parseModuleManifest(await readJson("ekklesia.module.json"));

    expect(packageJson.version).toBe(manifest.version);
    expect(MODULE_VERSION).toBe(manifest.version);
    expect(moduleRuntime.version).toBe(manifest.version);
  });

  it("uses one module id in the manifest, runtime, schema metadata, and migration policy", async () => {
    const manifest = parseModuleManifest(await readJson("ekklesia.module.json"));
    const policy = parseModuleMigrationPolicy(await readJson("drizzle/meta/_ekklesia.json"));

    expect(moduleRuntime.id).toBe(manifest.id);
    expect(moduleSchema.moduleId).toBe(manifest.id);
    expect(policy.moduleId).toBe(manifest.id);
    expect(moduleRuntime.database ?? null).toEqual(manifest.database ?? null);
  });

  it("keeps every permission, capability, contribution, and table inside the module's namespace", async () => {
    const manifest = parseModuleManifest(await readJson("ekklesia.module.json"));
    const namespace = `${manifest.id}.`;
    const outside = [
      ...manifest.permissions.map((permission) => permission.id),
      ...manifest.capabilities.map((capability) => capability.id),
      ...manifest.contributions.map((contribution) => contribution.id),
    ].filter((id) => !id.startsWith(namespace));
    expect(outside).toEqual([]);

    const prefix = moduleTablePrefix(manifest.id);
    const foreign = moduleSchema.tables
      .map((table) => table.name)
      .filter((name) => !name.startsWith(prefix));
    expect(foreign).toEqual([]);
  });

  it("guards the display with a permission the manifest declares", async () => {
    const manifest = parseModuleManifest(await readJson("ekklesia.module.json"));
    const display = manifest.entrypoints.display;
    if (display === undefined) {
      // A module without a display declares nothing to guard.
      return;
    }
    expect(manifest.permissions.map((permission) => permission.id)).toContain(display.permission);
  });

  it("is a standalone ESM module package that installs without a credential", async () => {
    const packageJson = (await readJson("package.json")) as PackageJson;

    expect(packageJson.type).toBe("module");
    expect(packageJson.ekklesia?.layer).toBe("module");
    expect(packageJson.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+$/u);
    // `workspace:` ranges only resolve inside Ekklesia's own repository. A standalone module takes
    // the published packages.
    const ranges = Object.values({ ...packageJson.dependencies, ...packageJson.devDependencies });
    expect(ranges.filter((range) => range.startsWith("workspace:"))).toEqual([]);
    // Reading Ekklesia's package registry needs no account. A token here would be a leaked secret.
    expect(await readText(".npmrc")).not.toMatch(/_auth|_password|:username/iu);
  });
});

describe("merging to main", () => {
  // A merge queue waits for the required checks on its own commit. A workflow that never starts there
  // leaves every pull request waiting until the queue drops it.
  it("runs CI for a merge queue", async () => {
    const workflow = await readText(".github/workflows/ci.yml");
    expect(workflow).toMatch(/^ {2}merge_group:\n {4}types:\n {6}- checks_requested$/mu);
  });

  it("names a code owner for every file", async () => {
    expect(await readText(".github/CODEOWNERS")).toMatch(/^\* @\S+$/mu);
  });
});

/** One value of a file that pins an Ekklesia release. */
async function pinned(file: string, name: string): Promise<string | undefined> {
  return new RegExp(`^${name}=(.+)$`, "mu").exec(await readText(file))?.[1];
}

describe("releasing", () => {
  it("takes the release tool from one released Ekklesia, by its tag and commit", async () => {
    const pin = (name: string) => pinned("ci/release-tool.env", name);
    expect(await pin("EKKLESIA_PLATFORM_REPOSITORY")).toBe(
      "https://github.com/ZayinSoftware/Ekklesia.git",
    );
    expect(await pin("EKKLESIA_PLATFORM_TAG")).toMatch(/^v\d+\.\d+\.\d+$/u);
    expect(await pin("EKKLESIA_PLATFORM_COMMIT")).toMatch(/^[0-9a-f]{40}$/u);
  });

  it("compares Ekklesia's two release files with that release's in every pull request", async () => {
    const ci = await readText(".github/workflows/ci.yml");
    const tool = "build/release-tool/scripts/module-release";
    expect(ci).toContain(`cmp ${tool}/release.yml .github/workflows/release.yml`);
    expect(ci).toContain(`cmp ${tool}/fetch-platform.sh ci/fetch-platform.sh`);
  });

  it("names who may release, and gives what decides a release a code owner", async () => {
    const maintainers = (await readText(".github/release-maintainers.txt"))
      .split("\n")
      .filter((line) => line.trim() !== "" && !line.startsWith("#"));
    expect(maintainers.length).toBeGreaterThan(0);
    const owners = await readText(".github/CODEOWNERS");
    for (const file of [
      "/.github/workflows/",
      "/.github/release-maintainers.txt",
      "/.github/unfinished-releases.txt",
      "/.github/release-authorizations/",
      "/ci/release-tool.env",
      "/ci/fetch-platform.sh",
    ]) {
      expect(owners).toMatch(new RegExp(`^${file.replaceAll(".", "\\.")} @\\S+$`, "mu"));
    }
  });
});

describe("the integration test", () => {
  const pin = (name: string) => pinned("ci/platform.env", name);

  // The range is a promise to every installation it admits, so the oldest one is what CI runs.
  it("runs in the oldest Ekklesia the manifest admits", async () => {
    const manifest = parseModuleManifest(await readJson("ekklesia.module.json"));
    const oldest = /^(?:>=|\^)(\d+\.\d+\.\d+)(?:\s|$)/u.exec(manifest.compatibility.platform)?.[1];
    expect(oldest).toBeDefined();
    expect(await pin("EKKLESIA_PLATFORM_TAG")).toBe(`v${oldest}`);
    expect(await pin("EKKLESIA_PLATFORM_COMMIT")).toMatch(/^[0-9a-f]{40}$/u);
  });

  it("installs the package CI built, and always removes the Docker stacks it started", async () => {
    const workflow = await readText(".github/workflows/ci.yml");
    const job = /^ {2}integration:\n(?: {4}.*\n|\n)+/mu.exec(workflow)?.[0] ?? "";
    expect(job).toMatch(/EXPECTED_PACKAGE_SHA256: \$\{\{ needs\.package\.outputs\.sha256 \}\}/u);
    expect(job).not.toContain("ci/package.sh");
    const steps = job.split(/^ {6}- name: /mu);
    expect(steps.at(-1)).toContain("if: always()");
    expect(steps.at(-1)).toContain("ci-sweep.sh --job");
  });
});
